import { z } from 'zod'
import { AiCache, AiUsage } from '../../models/index.js'
import { sha256 } from '../../utils/crypto.js'
import { AppError } from '../../utils/http.js'
import { addTokens, aiAvailable } from './budget.js'
import { maskPii, pricesGrounded } from './guard.js'
import type { Prompt } from './prompts/base.js'
import { costOf, GEMINI_MODEL, generateJson, ProviderError, type Media, type Usage } from './provider.js'

const CACHE_MS = 7 * 24 * 60 * 60 * 1000

export async function record(feature: string, startedAt: number, usage: Partial<Usage>, result: { ok: boolean; errorCode?: string; sessionId?: string }) {
  const { promptTokens = 0, completionTokens = 0, model = GEMINI_MODEL } = usage
  await Promise.all([
    AiUsage.create({ feature, model, promptTokens, completionTokens, costUsd: costOf({ model, promptTokens, completionTokens }), latencyMs: Date.now() - startedAt, ...result } as never),
    promptTokens + completionTokens ? addTokens(promptTokens + completionTokens) : null,
  ]).catch((e) => console.error('[ai] usage log failed', e))
}

export interface Input {
  /** From our database. The only source of prices. */
  facts?: string
  /** From a visitor or client; already cleaned by guard.ts. */
  user?: string
  extra?: string
  media?: Media[]
  sessionId?: string
  /** Off for anything personal or that should vary. */
  cache?: boolean
  /** Amounts the person typed themselves may be repeated back. */
  allowUserAmounts?: boolean
  /** Transcripts repeat whatever was said, numbers included. */
  verbatim?: boolean
}

/**
 * Runs a prompt and returns validated data, or null when AI is off, over budget or failing.
 * Callers must handle null with a manual path.
 */
export async function generate<T>(prompt: Prompt<T>, input: Input): Promise<T | null> {
  if (!(await aiAvailable())) return null
  const user = [input.facts && `<facts>\n${input.facts}\n</facts>`, input.extra, input.user && `<user_content>\n${input.user}\n</user_content>`].filter(Boolean).join('\n\n')
  const key = sha256(JSON.stringify([prompt.name, prompt.version, GEMINI_MODEL, user.toLowerCase().replace(/\s+/g, ' '), input.media?.map((m) => sha256(m.data))]))
  if (input.cache) {
    const hit = await AiCache.findOne({ key, expiresAt: { $gt: new Date() } }).lean()
    const parsed = hit && prompt.schema.safeParse(hit.value)
    if (parsed?.success) return parsed.data
  }
  const { $schema: _schema, ...schema } = z.toJSONSchema(prompt.schema) as Record<string, unknown>
  let problem = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    const startedAt = Date.now()
    try {
      const { text, usage } = await generateJson({
        system: prompt.system, schema, media: input.media, maxTokens: prompt.maxTokens ?? 1000, temperature: prompt.temperature ?? 0.4,
        user: problem ? `${user}\n\nYour last answer was rejected: ${problem}. Follow the schema and the rules.` : user,
      })
      const data = read(prompt.schema, text)
      const allowed = `${input.facts ?? ''} ${input.allowUserAmounts ? (input.user ?? '') : ''}`
      problem = !data ? 'it did not match the schema' : !input.verbatim && !pricesGrounded(JSON.stringify(data), allowed) ? 'it contained an amount or percentage that is not in <facts>' : ''
      await record(prompt.name, startedAt, usage, { ok: !problem, errorCode: problem ? (data ? 'UNGROUNDED_PRICE' : 'BAD_OUTPUT') : undefined, sessionId: input.sessionId })
      if (problem || !data) continue
      if (input.cache) await AiCache.updateOne({ key }, { value: data, expiresAt: new Date(Date.now() + CACHE_MS) }, { upsert: true }).catch(() => {})
      return data
    } catch (error) {
      const code = error instanceof ProviderError ? error.code : (error as Error).name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK'
      console.error(`[ai] ${prompt.name} ${code}: ${maskPii((error as Error).message)}`)
      await record(prompt.name, startedAt, {}, { ok: false, errorCode: code, sessionId: input.sessionId })
      return null
    }
  }
  return null
}

function read<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    return schema.parse(JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')))
  } catch {
    return null
  }
}

export const aiOff = () => new AppError(503, 'AI_UNAVAILABLE', 'This helper is not available right now')
/** For admin buttons, where there is nothing to fall back to except doing it by hand. */
export async function mustGenerate<T>(prompt: Prompt<T>, input: Input): Promise<T> {
  const data = await generate(prompt, input)
  if (!data) throw aiOff()
  return data
}
