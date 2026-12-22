import { Booking, Client, ClientProject, Deliverable, Gear, getSettings, Lead, Media, ReviewComment } from '../../models/index.js'
import { formatDay, pkr } from '../../utils/dates.js'
import { badRequest, notFound } from '../../utils/http.js'
import { defaultStatus, STAGE_LABEL } from '../delivery.js'
import { burnSubtitles } from '../media/index.js'
import { generate, mustGenerate, record } from './client.js'
import { audio, frames } from './media.js'
import { changeSummaryPrompt, cutdownsPrompt, statusPrompt, transcriptPrompt, translatePrompt } from './prompts/delivery.js'
import { callSheetPrompt, metadataPrompt, replyPrompt, shotPlanPrompt, treatmentPrompt } from './prompts/studio.js'
import { tasksPrompt } from './prompts/tasks.js'
import { whisper, WHISPER_MODEL } from './provider.js'

// Text written by clients is long-lived data here, so it goes in as user content and is never treated as facts.

// ── speech ──
export interface Segment { start: number; end: number; text: string }
export async function transcribe(sound: { mimeType: string; data: string }, sessionId?: string): Promise<{ text: string; language: string; segments: Segment[] } | null> {
  const startedAt = Date.now()
  try {
    const result = await whisper(sound)
    if (result) {
      await record('transcript', startedAt, { model: WHISPER_MODEL }, { ok: true, sessionId })
      return result
    }
  } catch (error) {
    console.error('[ai] whisper', (error as Error).message)
    await record('transcript', startedAt, { model: WHISPER_MODEL }, { ok: false, errorCode: 'WHISPER', sessionId })
  }
  const data = await generate(transcriptPrompt, { extra: 'Transcribe the attached recording.', media: [sound], sessionId, verbatim: true })
  return data && { ...data, text: data.segments.map((s) => s.text).join(' ') }
}

const stamp = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000))
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)},${String(ms % 1000).padStart(3, '0')}`
}
export const toSrt = (segments: Segment[]) => segments.map((s, i) => `${i + 1}\n${stamp(s.start)} --> ${stamp(Math.max(s.end, s.start + 0.5))}\n${s.text.trim()}\n`).join('\n')

const loadVersion = async (deliverableId: string) => {
  const deliverable = await Deliverable.findOne({ _id: deliverableId })
  if (!deliverable) throw notFound('Version')
  return deliverable
}

export async function makeSubtitles(deliverableId: string) {
  const deliverable = await loadVersion(deliverableId)
  const media = await Media.findOne({ _id: deliverable.media }).lean()
  const sound = media && (await audio(media))
  if (!media || !sound) throw badRequest('This video is too large to transcribe here. Upload an SRT file instead')
  const heard = await transcribe(sound)
  if (!heard) throw badRequest('The video could not be transcribed. Try again, or upload an SRT file')
  const segments = heard.segments.filter((s) => s.text.trim())
  if (!segments.length) throw badRequest('No speech was found in this video')
  const versions: { lang: 'en' | 'ur'; srt: string; burnedInUrl?: string }[] = []
  for (const [lang, name] of [['en', 'English'], ['ur', 'Urdu']] as const) {
    if (new RegExp(`^(${lang}|${name})`, 'i').test(heard.language)) { versions.push({ lang, srt: toSrt(segments) }); continue }
    const lines: string[] = []
    // Short batches keep the line count honest.
    for (let i = 0; i < segments.length; i += 60) {
      const batch = segments.slice(i, i + 60)
      const out = await mustGenerate(translatePrompt, { facts: `Target language: ${name}. Lines: ${batch.length}.`, user: batch.map((s, n) => `${n + 1}. ${s.text}`).join('\n'), verbatim: true })
      if (out.lines.length !== batch.length) throw badRequest(`The ${name} translation came back incomplete. Try again`)
      lines.push(...out.lines.map((l) => l.replace(/^\d+\.\s*/, '')))
    }
    versions.push({ lang, srt: toSrt(segments.map((s, i) => ({ ...s, text: lines[i]! }))) })
  }
  for (const v of versions) v.burnedInUrl = (await burnSubtitles(media, v.srt, v.lang).catch((e) => { console.error('[media] subtitles', e); return null })) ?? undefined
  deliverable.set('subtitles', versions)
  await deliverable.save()
  return versions
}

// ── delivery ──
export async function commentTasks(deliverableId: string) {
  const comments = await ReviewComment.find({ deliverableId, status: 'open' }).sort({ timecodeSeconds: 1 }).lean()
  if (!comments.length) throw badRequest('There are no open comments to sort')
  const byId = new Map(comments.map((c) => [String(c._id), c]))
  const result = await mustGenerate(tasksPrompt, {
    user: comments.map((c) => `id ${c._id} at ${c.timecodeDisplay} by ${c.authorType}: ${c.body}${c.replies.length ? ` | replies: ${c.replies.map((r) => r.body).join(' / ')}` : ''}`).join('\n'), allowUserAmounts: true,
  })
  const placed = new Set<string>()
  const tasks = result.tasks.map((t) => ({ ...t, commentIds: t.commentIds.filter((c) => byId.has(c) && !placed.has(c) && placed.add(c)) })).filter((t) => t.commentIds.length)
  // A comment the model dropped must not disappear from the edit list.
  for (const c of comments) if (!placed.has(String(c._id))) tasks.push({ group: 'other', priority: 'medium', task: c.body, commentIds: [String(c._id)] })
  await ReviewComment.bulkWrite(tasks.flatMap((t) => t.commentIds.map((c) => ({ updateOne: { filter: { _id: byId.get(c)!._id }, update: { $set: { taskGroup: t.group, priority: t.priority } } } }))))
  const rank = { high: 0, medium: 1, low: 2 }
  const timed = tasks.map((t) => ({ ...t, timecodeSeconds: Math.min(...t.commentIds.map((c) => byId.get(c)!.timecodeSeconds)) })).sort((a, b) => rank[a.priority] - rank[b.priority] || a.timecodeSeconds - b.timecodeSeconds)
  return { summary: result.summary, groups: (['cut', 'color', 'audio', 'graphics', 'other'] as const).map((group) => ({ group, tasks: timed.filter((t) => t.group === group) })).filter((g) => g.tasks.length) }
}

export async function changeSummary(deliverableId: string) {
  const deliverable = await loadVersion(deliverableId)
  const previous = await Deliverable.findOne({ clientProjectId: deliverable.clientProjectId, version: { $lt: deliverable.version } }).sort({ version: -1 }).lean()
  if (!previous) throw badRequest('This is the first version')
  const comments = await ReviewComment.find({ deliverableId: previous._id }).sort({ timecodeSeconds: 1 }).lean()
  return mustGenerate(changeSummaryPrompt, {
    facts: `New version: ${deliverable.label}. Previous version: ${previous.label}. Team notes: ${deliverable.notesFromTeam || 'none'}.`, allowUserAmounts: true,
    user: comments.map((c) => `[${c.status}] ${c.timecodeDisplay} ${c.body}`).join('\n') || 'No comments were left.',
  })
}

export async function cutdowns(deliverableId: string) {
  const deliverable = await loadVersion(deliverableId)
  const media = await Media.findOne({ _id: deliverable.media }).lean()
  const length = media?.duration ?? deliverable.durationSeconds
  if (!media || !length) throw badRequest('The length of this video is not known')
  const srt = deliverable.subtitles.find((s) => s.lang === 'en')?.srt
  const seen = await frames(media)
  const result = await mustGenerate(cutdownsPrompt, {
    facts: `Film length: ${length.toFixed(1)} seconds.${seen.seconds.length ? ` Frames attached, taken at ${seen.seconds.join(', ')} seconds.` : ''}`, user: srt ? `Transcript:\n${srt.slice(0, 12_000)}` : undefined, media: seen.media, verbatim: true,
  })
  const usable = result.cutdowns.filter((c) => c.endSeconds > c.startSeconds && c.endSeconds <= length + 0.5)
  if (!usable.length) throw badRequest('No usable suggestions this time. Try again')
  deliverable.set('cutdowns', usable)
  await deliverable.save()
  return usable
}

export async function statusLine(projectId: string) {
  const project = await ClientProject.findOne({ _id: projectId })
  if (!project) throw notFound('Project')
  const latest = await Deliverable.findOne({ clientProjectId: project._id }).sort({ version: -1 }).lean()
  const result = await generate(statusPrompt, {
    facts: `Project: ${project.title}. Stage: ${STAGE_LABEL[project.stage!]}. Expected delivery: ${formatDay(project.expectedDeliveryAt)}. Latest version: ${latest ? `${latest.label}, ${latest.status}` : 'none yet'}. Today: ${formatDay(new Date())}.`,
  })
  project.set('statusSummary', { text: result?.text ?? defaultStatus(project), generatedAt: new Date() })
  await project.save()
  return project.statusSummary
}

// ── studio ──
export async function mediaMetadata(mediaId: string, hint: { title?: string; type?: string }) {
  const media = await Media.findOne({ _id: mediaId })
  if (!media) throw notFound('Media')
  const seen = await frames(media.toObject())
  if (!seen.media.length) throw badRequest('There is no picture to look at yet')
  const { thumbnailFrame, ...rest } = await mustGenerate(metadataPrompt, {
    facts: `${hint.title ? `Working title: ${hint.title}. ` : ''}${hint.type ? `Type: ${hint.type}. ` : ''}${seen.media.length} frame(s) attached, numbered from 1.`, media: seen.media, cache: true,
  })
  media.set({ 'aiGenerated.alt': rest.alt, 'aiGenerated.tags': rest.tags, ...(media.alt ? {} : { alt: rest.alt }) })
  await media.save()
  return { ...rest, thumbnailSeconds: seen.seconds[thumbnailFrame - 1] ?? null }
}

const leadText = (l: any) => [
  `Name: ${l.name}`, l.company && `Company: ${l.company}`, l.projectName && `Project: ${l.projectName}`, l.message && `Notes: ${l.message}`,
  l.brief && `Brief: ${JSON.stringify({ ...l.brief, rawInput: undefined, _id: undefined })}`,
].filter(Boolean).join('\n')
const leadFacts = (l: any) => [
  `Service: ${l.serviceSlug ?? 'not picked'}. Budget band chosen on the form: ${l.budgetRange}. Shoot date asked for: ${formatDay(l.shootDate)}. Locations: ${l.locationCount}.`,
  l.estimate?.approvedByAdmin ? `Approved range: ${pkr(l.estimate.minPKR)} to ${pkr(l.estimate.maxPKR)}.` : 'No approved price yet.',
].join('\n')
export async function loadLead(leadId: string) {
  const lead = await Lead.findOne({ _id: leadId }).lean()
  if (!lead) throw notFound('Lead')
  return lead
}

export async function replyDraft(leadId: string) {
  const lead = await loadLead(leadId)
  const samples = ((await getSettings()).replySamples ?? []).filter(Boolean)
  return mustGenerate(replyPrompt, { facts: `${leadFacts(lead)}\n${samples.length ? `Sample replies, for tone only:\n${samples.join('\n---\n')}` : 'No sample replies saved. Keep it warm and brief.'}`, user: leadText(lead), allowUserAmounts: true })
}
export async function leadDocument(leadId: string, kind: 'treatment' | 'shot-plan') {
  const lead = await loadLead(leadId)
  const gear = kind === 'shot-plan' ? `\nOur gear: ${(await Gear.find({ isActive: true }).select('name category').lean()).map((g) => `${g.name} (${g.category})`).join(', ') || 'not listed'}.` : ''
  return mustGenerate(kind === 'treatment' ? treatmentPrompt : shotPlanPrompt, { facts: leadFacts(lead) + gear, user: leadText(lead), allowUserAmounts: true })
}

/** Always returns something: without AI it is the same sheet with the known details filled in. */
export async function callSheet(bookingId: string) {
  const booking = await Booking.findOne({ _id: bookingId }).lean()
  if (!booking) throw notFound('Booking')
  const [client, lead, project] = await Promise.all([booking.clientId && Client.findOne({ _id: booking.clientId }).lean(), booking.leadId && Lead.findOne({ _id: booking.leadId }).lean(), booking.clientProjectId && ClientProject.findOne({ _id: booking.clientProjectId }).lean()])
  const dates = formatDay(booking.start) === formatDay(booking.end) ? formatDay(booking.start) : `${formatDay(booking.start)} to ${formatDay(booking.end)}`
  const list = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join('\n') : '- To confirm')
  const facts = `Shoot: ${booking.title}. Dates: ${dates}. Location: ${booking.location || 'to confirm'}. Crew: ${booking.crew.join(', ') || 'to confirm'}. Gear: ${booking.gear.join(', ') || 'to confirm'}. Client: ${client ? (client.company ?? client.name) : 'to confirm'}.`
  const result = await generate(callSheetPrompt, { facts, user: [booking.notes, project?.description, lead && leadText(lead)].filter(Boolean).join('\n') || undefined, allowUserAmounts: true })
  return {
    body: result?.body ?? `# Shoot\n- ${booking.title}\n- ${dates}\n\n# Schedule\n- Crew call: To confirm\n- First shot: To confirm\n- Wrap: To confirm\n\n# Location\n- ${booking.location || 'To confirm'}\n\n# Crew\n${list(booking.crew)}\n\n# Gear\n${list(booking.gear)}\n\n# Shot list\n${list(lead?.brief?.shotTypes ?? [])}\n\n# Notes\n- ${booking.notes || 'None'}`,
    usedAi: Boolean(result),
  }
}
