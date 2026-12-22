import { Router, type Request, type Response } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { limit } from '../../middleware/rateLimit.js'
import { AiUsage } from '../../models/index.js'
import { aiAvailable } from '../../services/ai/budget.js'
import { aiOff, generate, mustGenerate, record } from '../../services/ai/client.js'
import { nearest } from '../../services/ai/embeddings.js'
import { transcribe } from '../../services/ai/features.js'
import { cleanUserText, maskPii, pricesGrounded, publicText } from '../../services/ai/guard.js'
import { projectFacts, projectsByIds, serviceFacts, siteFacts, textSearch } from '../../services/ai/knowledge.js'
import { briefPrompt } from '../../services/ai/prompts/brief.js'
import { ACTIONS, conciergeSystem } from '../../services/ai/prompts/concierge.js'
import { referencesPrompt } from '../../services/ai/prompts/references.js'
import { searchPrompt } from '../../services/ai/prompts/search.js'
import { teaserPrompt } from '../../services/ai/prompts/teaser.js'
import { streamChat, type Media, type Usage } from '../../services/ai/provider.js'
import { activePackages, packageNudge, recommendAddOns, suggestTier } from '../../services/quote/index.js'
import { AppError, badRequest, ok, wrap } from '../../utils/http.js'
import { text } from '../../utils/schemas.js'

export const aiRouter = Router()

const session = z.string().regex(/^[\w-]{8,64}$/).optional()
const MAX_QUESTIONS = 3
const slow = limit(60, 40, 'You have used this helper a lot. Send us the form or a WhatsApp message instead')

/** Second limit, by browser session, so one visitor behind a shared address cannot use up everyone's share. */
async function sessionBudget(sessionId?: string) {
  if (!sessionId || process.env.RATE_LIMIT_OFF === 'true') return
  const used = await AiUsage.countDocuments({ sessionId, createdAt: { $gt: new Date(Date.now() - 3_600_000) } })
  if (used >= 60) throw new AppError(429, 'RATE_LIMITED', 'You have used this helper a lot. Send us the form or a WhatsApp message instead')
}

/** Typed server-sent events. Every stream ends with `done` or `error`, so the page always knows where it stands. */
function openStream(req: Request, res: Response) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no', Connection: 'keep-alive' })
  let open = true
  req.on('close', () => { open = false })
  return { send: (event: string, data: unknown = {}) => { if (open) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`) }, isOpen: () => open, end: () => res.end() }
}

// ── add-ons: rules over the database, so this works with AI switched off ──
const scopeSchema = z.object({
  serviceSlug: text(120).optional(), packageTier: z.number().int().min(1).max(3).optional(), locationCount: z.number().int().min(1).max(50).default(1),
  deliverables: z.array(text(200)).max(12).default([]), text: text(2000).default(''),
})
aiRouter.post('/addons', limit(1, 40), wrap(async (req, res) => {
  const scope = scopeSchema.parse(req.body)
  const packages = await activePackages()
  ok(res, { items: recommendAddOns(packages, scope), nudge: packageNudge(packages, scope) })
}))

// ── semantic search, with word matching underneath ──
aiRouter.post('/search', limit(1, 20), wrap(async (req, res) => {
  const input = z.object({ q: text(300).min(2, 'Tell us what you are looking for'), sessionId: session }).parse(req.body)
  await sessionBudget(input.sessionId)
  const q = publicText(input.q, 300)
  const byWord = await textSearch(q)
  const byMeaning = await nearest('Project', q, 8, input.sessionId)
  const ids = byMeaning ?? byWord.map((p) => p._id)
  let items = await projectsByIds(ids)
  let reasons: Record<string, string> = Object.fromEntries(byWord.map((p) => [String(p._id), `Matches ${p.hits.slice(0, 3).join(', ')}`]))
  if (items.length) {
    const ranked = await generate(searchPrompt, { facts: items.map(projectFacts).join('\n'), user: q, sessionId: input.sessionId, cache: true })
    if (ranked) {
      const known = new Set(items.map((p) => String(p._id)))
      const good = ranked.matches.filter((m) => known.has(m.id))
      reasons = Object.fromEntries(good.map((m) => [m.id, m.reason]))
      items = good.flatMap((m) => items.find((p) => String(p._id) === m.id) ?? [])
    }
  }
  ok(res, { items, reasons, mode: byMeaning ? 'meaning' : 'words' })
}))

// ── brief builder ──
const answers = z.array(z.object({ question: text(300), answer: text(600) })).max(MAX_QUESTIONS).default([])
aiRouter.post('/brief', slow, wrap(async (req, res) => {
  const input = z.object({ text: text(3000).min(5, 'Tell us a little more'), answers, sessionId: session }).parse(req.body)
  await sessionBudget(input.sessionId)
  const idea = publicText(input.text, 3000)
  const replies = input.answers.map((a) => ({ question: cleanUserText(a.question, 300), answer: cleanUserText(a.answer, 600) || 'Not sure' }))
  if (!(await aiAvailable())) throw aiOff()
  const stream = openStream(req, res)
  try {
    stream.send('status', { text: 'Reading your idea' })
    const left = MAX_QUESTIONS - replies.length
    const working = setTimeout(() => stream.send('status', { text: 'Writing the brief' }), 1500)
    const result = await generate(briefPrompt, {
      facts: await serviceFacts(), extra: `<remaining_questions>${left}</remaining_questions>`, sessionId: input.sessionId, cache: true, allowUserAmounts: true,
      user: [idea, ...replies.map((a) => `Asked: ${a.question}\nAnswered: ${a.answer}`)].join('\n\n'),
    })
    clearTimeout(working)
    if (!result) return stream.send('error', { message: 'The brief builder is not answering right now. The form below works just as well.' })
    for (const [key, value] of Object.entries(result.brief)) if (value.length) stream.send('field', { key, value })
    if (left > 0 && result.question) return stream.send('question', { question: result.question, suggestions: result.suggestions, number: replies.length + 1, of: MAX_QUESTIONS })
    const packages = await activePackages()
    const scope = { deliverables: result.brief.deliverables, locationCount: result.locationCount }
    const fit = suggestTier(packages, scope)
    const services = await serviceFacts()
    stream.send('brief', {
      brief: { ...result.brief, rawInput: [idea, ...replies.map((a) => `${a.question} ${a.answer}`)].join('\n').slice(0, 4000) }, locationCount: result.locationCount,
      serviceSlug: services.includes(`slug ${result.serviceSlug}:`) && result.serviceSlug ? result.serviceSlug : null,
      // Published starting price only. The estimate for this project stays with the studio until it is approved.
      package: fit && { name: fit.name, tier: fit.tier, startingPricePKR: fit.startingPricePKR, isPlaceholderPricing: fit.isPlaceholderPricing },
    })
  } catch (error) {
    console.error('[ai] brief', maskPii((error as Error).message))
    stream.send('error', { message: 'The brief builder stopped. The form below works just as well.' })
  } finally {
    stream.send('done')
    stream.end()
  }
}))

// ── voice ──
const audioUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 6_000_000, files: 1 }, fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith('audio/') || file.mimetype === 'video/webm') })
aiRouter.post('/transcribe', limit(60, 15), wrap(async (_req, _res, next) => { if (!(await aiAvailable())) throw aiOff(); next() }), audioUpload.single('audio'), wrap(async (req, res) => {
  if (!req.file) throw badRequest('Record a voice note first')
  const sessionId = session.catch(undefined).parse(req.body.sessionId)
  await sessionBudget(sessionId)
  const heard = await transcribe({ mimeType: req.file.mimetype.split(';')[0]!.replace('video/', 'audio/'), data: req.file.buffer.toString('base64') }, sessionId)
  if (!heard) throw aiOff()
  if (!heard.text.trim()) throw badRequest('We could not hear anything. Try again closer to the microphone')
  ok(res, { text: heard.text.slice(0, 3000) })
}))

// ── reference analyzer ──
const imageUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 4_000_000, files: 4 }, fileFilter: (_req, file, cb) => cb(null, /^image\/(jpeg|png|webp)$/.test(file.mimetype)) })
const VIDEO_ID: [RegExp, (id: string) => string][] = [
  [/^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})(?![\w-])/, (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`],
]
/** Only turns a YouTube link into its public thumbnail. Any other address is refused, so visitors cannot make the server fetch things. */
async function fromLink(link: string): Promise<Media | null> {
  for (const [pattern, thumbnail] of VIDEO_ID) {
    const found = link.match(pattern)
    if (!found) continue
    const res = await fetch(thumbnail(found[1]!), { signal: AbortSignal.timeout(8000), redirect: 'error' }).catch(() => null)
    if (res?.ok) return { mimeType: 'image/jpeg', data: Buffer.from(await res.arrayBuffer()).toString('base64') }
  }
  return null
}
aiRouter.post('/references', limit(60, 10), wrap(async (_req, _res, next) => { if (!(await aiAvailable())) throw aiOff(); next() }), imageUpload.array('images', 4), wrap(async (req, res) => {
  const links = z.array(z.string().max(300)).max(4).parse([req.body.links ?? []].flat().filter(Boolean))
  const sessionId = session.catch(undefined).parse(req.body.sessionId)
  await sessionBudget(sessionId)
  const files = ((req.files as Express.Multer.File[]) ?? []).map((f) => ({ mimeType: f.mimetype, data: f.buffer.toString('base64') }))
  const fetched = (await Promise.all(links.slice(0, 4 - files.length).map(fromLink))).filter((m): m is Media => Boolean(m))
  const media = [...files, ...fetched]
  if (!media.length) throw badRequest(links.length ? 'We can only read YouTube links. Upload a few screenshots instead' : 'Add up to 4 images, or a YouTube link')
  const result = await mustGenerate(referencesPrompt, { extra: `${media.length} reference frame(s) attached.`, media, sessionId, cache: true })
  const { searchTerms, ...analysis } = result
  const ids = (await nearest('Project', searchTerms, 3, sessionId)) ?? (await textSearch(searchTerms, 3)).map((p) => p._id)
  ok(res, { ...analysis, items: await projectsByIds(ids), skippedLinks: links.length - fetched.length })
}))

// ── concept teaser ──
aiRouter.post('/teaser', limit(24 * 60, 3, 'You have had your free concept for today. Send us the idea and Sadiq will take it further'), wrap(async (req, res) => {
  const input = z.object({ brand: text(600).min(5, 'Tell us what your brand sells'), sessionId: z.string().regex(/^[\w-]{8,64}$/) }).parse(req.body)
  const brand = publicText(input.brand, 600)
  if (await AiUsage.exists({ feature: 'teaser', sessionId: input.sessionId, ok: true })) throw new AppError(429, 'ONE_PER_VISIT', 'You have had your free concept. Send us the idea and Sadiq will take it further')
  ok(res, await mustGenerate(teaserPrompt, { user: brand, sessionId: input.sessionId }))
}))

// ── concierge ──
const TAG = new RegExp(`\\[\\[(${ACTIONS.join('|')})\\]\\]`, 'i')
aiRouter.post('/concierge', slow, wrap(async (req, res) => {
  const input = z.object({ messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: text(1500) })).min(1).max(16), sessionId: session }).parse(req.body)
  await sessionBudget(input.sessionId)
  const last = input.messages.at(-1)!
  if (last.role !== 'user') throw badRequest('Ask a question first')
  const question = publicText(last.content, 1500)
  if (!(await aiAvailable())) throw aiOff()
  const facts = await siteFacts(question, input.sessionId)
  const stream = openStream(req, res)
  const startedAt = Date.now()
  let usage: Partial<Usage> = {}
  let failed: string | undefined
  // Whole sentences are checked before any of them is shown, so a wrong price never appears on screen.
  let pending = ''
  let said = ''
  const flush = (all: boolean) => {
    for (;;) {
      const cut = pending.search(/[.!?۔]["')]?\s|\n/)
      const end = cut < 0 ? (all ? pending.length : 0) : cut + (pending[cut] === '\n' ? 1 : pending.slice(cut).search(/\s/) + 1)
      if (!end) return true
      const sentence = pending.slice(0, end)
      pending = pending.slice(end)
      const action = sentence.match(TAG)?.[1]?.toLowerCase()
      const clean = sentence.replace(TAG, '').replace(/[*#`]/g, '')
      if (!pricesGrounded(clean, facts)) return false
      if (clean.trim()) { said += clean; stream.send('text', { text: clean }) }
      if (action) stream.send('action', { action })
      if (!pending) return true
    }
  }
  try {
    const turns = input.messages.slice(-10, -1).map((m) => ({ role: m.role, content: cleanUserText(m.content, 1500) || '(removed)' }))
    let grounded = true
    // Earlier replies come back from the browser, so they are quoted as untrusted text instead of being replayed as our own words.
    const history = turns.length ? `Conversation so far:\n${turns.map((t) => `${t.role === 'user' ? 'Visitor' : 'You'}: ${t.content}`).join('\n')}\n\n` : ''
    for await (const chunk of streamChat({ system: `${conciergeSystem}\n\n<facts>\n${facts}\n</facts>`, turns: [{ role: 'user', content: `<user_content>\n${history}Visitor asks now: ${question}\n</user_content>` }], maxTokens: 500 }, (u) => { usage = u })) {
      pending += chunk
      grounded = flush(false)
      if (!grounded || !stream.isOpen()) break
    }
    if (grounded) grounded = flush(true)
    if (!grounded) {
      failed = 'UNGROUNDED_PRICE'
      stream.send('text', { text: `${said ? ' ' : ''}Let me get Sadiq to confirm the exact figure for you.` })
      stream.send('action', { action: 'confirm' })
    } else if (!said.trim()) { failed = 'EMPTY'; stream.send('error', { message: 'No answer came back. Message us on WhatsApp and we will help.' }) }
  } catch (error) {
    failed = 'STREAM'
    console.error('[ai] concierge', maskPii((error as Error).message))
    stream.send('error', { message: 'The chat stopped working. Message us on WhatsApp and we will help.' })
  } finally {
    await record('concierge', startedAt, usage, { ok: !failed, errorCode: failed, sessionId: input.sessionId })
    stream.send('done')
    stream.end()
  }
}))
