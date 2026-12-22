import { env } from '../../config/env.js'
import { Booking, Client, ClientProject, getSettings, Invoice, Lead, OutreachDraft, Project } from '../../models/index.js'
import { DAY_MS, formatDay, pkr } from '../../utils/dates.js'
import { generate } from '../ai/client.js'
import { digestPrompt, revivePrompt } from '../ai/prompts/studio.js'
import { notifyOwner } from '../mail/index.js'

// ── pricing check ──
export const median = (n: number[]) => { const s = [...n].sort((a, b) => a - b); return s.length % 2 ? s[s.length >> 1]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2 }

/** Compares a quote with what similar won work was really billed at. Plain arithmetic, no AI. */
export async function pricingCheck(amount: number, scope: { serviceSlug?: string | null; packageTier?: number | null }, exceptProject?: unknown) {
  const won = await Lead.find({ status: 'won', convertedProjectId: { $ne: null }, ...(scope.serviceSlug && { serviceSlug: scope.serviceSlug }), ...(scope.packageTier && { packageTier: scope.packageTier }) }).select('convertedProjectId').lean()
  const totals = await Invoice.aggregate<{ _id: unknown; total: number }>([
    { $match: { deletedAt: null, status: { $in: ['sent', 'partial', 'paid'] }, clientProjectId: { $in: won.map((l) => l.convertedProjectId).filter((p) => String(p) !== String(exceptProject)) } } }, { $group: { _id: '$clientProjectId', total: { $sum: '$totalPKR' } } },
  ])
  if (totals.length < 3) return { verdict: 'unknown' as const, deals: totals.length, message: `Only ${totals.length} similar won project${totals.length === 1 ? '' : 's'} with an invoice. Needs 3 to compare.` }
  const typical = median(totals.map((t) => t.total))
  const verdict = amount < typical * 0.8 ? ('low' as const) : amount > typical * 1.5 ? ('high' as const) : ('fair' as const)
  const gap = Math.round(Math.abs(1 - amount / typical) * 100)
  return { verdict, deals: totals.length, typicalPKR: typical, message: `${verdict === 'fair' ? 'In line with' : `${gap}% ${verdict === 'low' ? 'below' : 'above'}`} ${totals.length} similar won projects (typical ${pkr(typical)}).` }
}

// ── quiet clients ──
/** Islamic months from the Umm al-Qura calendar; Pakistan's moon sighting can differ by a day or two. */
export function upcomingOccasions(now = new Date(), days = 60) {
  const hijri = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Karachi' })
  const solar = new Intl.DateTimeFormat('en-GB', { month: 'numeric', day: 'numeric', timeZone: 'Asia/Karachi' })
  const part = (f: Intl.DateTimeFormat, d: Date) => { const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value])); return `${Number(p.month)}-${Number(p.day)}` }
  const HIJRI: Record<string, string> = { '9-1': 'Ramadan', '10-1': 'Eid ul Fitr', '12-10': 'Eid ul Adha' }
  const SOLAR: Record<string, string> = { '3-23': 'Pakistan Day', '8-14': 'Independence Day', '12-25': 'Quaid-e-Azam Day', '1-1': 'New Year campaigns' }
  return Array.from({ length: days }, (_, i) => new Date(now.getTime() + (i + 7) * DAY_MS)).flatMap((d) => {
    const moon = HIJRI[part(hijri, d)]
    const sun = SOLAR[part(solar, d)]
    return [moon && { name: moon, date: d, text: `${moon}, around ${formatDay(d)}` }, sun && { name: sun, date: d, text: `${sun}, ${formatDay(d)}` }].filter((x): x is { name: string; date: Date; text: string } => Boolean(x))
  })
}

/** Writes a draft for each client quiet for 60 days or more. Sends nothing. */
export async function draftOutreach(now = new Date(), max = 10) {
  const since = new Date(now.getTime() - 60 * DAY_MS)
  const [busy, waiting] = await Promise.all([ClientProject.distinct('clientId', { deletedAt: null, $or: [{ updatedAt: { $gt: since } }, { isArchived: false, stage: { $ne: 'complete' } }] }), OutreachDraft.distinct('clientId', { deletedAt: null, $or: [{ status: 'draft' }, { status: 'dismissed', updatedAt: { $gt: since } }] })])
  const past = await ClientProject.distinct('clientId', { deletedAt: null })
  const clients = await Client.find({ _id: { $in: past, $nin: [...busy, ...waiting] }, $or: [{ lastOutreachAt: null }, { lastOutreachAt: { $lt: since } }] }).limit(max).lean()
  const occasion = upcomingOccasions(now)[0]
  let made = 0
  for (const client of clients) {
    const projects = await ClientProject.find({ clientId: client._id }).sort({ updatedAt: -1 }).limit(3).select('title updatedAt').lean()
    const idle = Math.floor((now.getTime() - (projects[0] as any).updatedAt.getTime()) / DAY_MS)
    const first = client.name.split(' ')[0]
    const draft = await generate(revivePrompt, { facts: `Client: ${client.name}${client.company ? `, ${client.company}` : ''}. Last project: ${projects[0]!.title}. Other projects: ${projects.slice(1).map((p) => p.title).join(', ') || 'none'}. Occasion coming up: ${occasion?.text ?? 'none'}.` })
    await OutreachDraft.create({
      clientId: client._id, reason: `Quiet for ${idle} days${occasion ? `. ${occasion.text} is coming up` : ''}`, subject: draft?.subject ?? `After ${projects[0]!.title}`,
      body: draft?.body ?? `Salam ${first},\n\nIt has been a while since ${projects[0]!.title}. ${occasion ? `${occasion.name} is coming up, and if you are planning anything around it I would be glad to help you prepare early.` : 'If you have something new coming up, I would be glad to help you plan it.'}\n\nTell me what you have in mind and I will send a few ideas.\n\nSadiq\nSBN Visuals`,
    })
    made++
  }
  return made
}

// ── weekly digest ──
export async function weeklyDigest(now = new Date()) {
  const week = new Date(now.getTime() - 7 * DAY_MS)
  const [leads, stale, shoots, overdue, projects, wonMonth, leadsMonth] = await Promise.all([
    Lead.find({ createdAt: { $gte: week } }).select('serviceSlug status').lean(), Lead.find({ status: { $in: ['new', 'contacted', 'quoted'] }, updatedAt: { $lt: new Date(now.getTime() - 5 * DAY_MS) } }).sort({ score: -1 }).limit(8).select('name score status').lean(),
    Booking.find({ status: { $in: ['tentative', 'confirmed'] }, start: { $gte: now, $lte: new Date(now.getTime() + 14 * DAY_MS) } }).sort({ start: 1 }).lean(), Invoice.find({ status: { $in: ['sent', 'partial'] }, dueAt: { $lt: now } }).populate('clientId', 'name').lean(),
    Project.find({ 'stats.opens': { $gt: 0 } }).sort({ 'stats.opens': -1 }).limit(5).select('title stats').lean(), Lead.countDocuments({ status: 'won', createdAt: { $gte: new Date(now.getTime() - 30 * DAY_MS) } }), Lead.countDocuments({ createdAt: { $gte: new Date(now.getTime() - 30 * DAY_MS) } }),
  ])
  const byService = Object.entries(leads.reduce<Record<string, number>>((all, l) => { const k = l.serviceSlug?.replace(/-/g, ' ') ?? 'no service picked'; return { ...all, [k]: (all[k] ?? 0) + 1 } }, {})).sort((a, b) => b[1] - a[1])
  const rows: [string, string][] = [
    ['New leads', `${leads.length}${byService.length ? ` (${byService.map(([k, n]) => `${k} ${n}`).join(', ')})` : ''}`], ['Won, last 30 days', leadsMonth ? `${wonMonth} of ${leadsMonth} leads (${Math.round((wonMonth / leadsMonth) * 100)}%)` : 'No leads yet'],
    ['Most opened projects', projects.map((p) => `${p.title} (${p.stats?.opens})`).join(', ') || 'None yet'], ['Needs a follow-up', stale.map((l) => `${l.name} (${l.status}, score ${l.score})`).join(', ') || 'Nobody'],
    ['Shoots in 14 days', shoots.map((b) => `${b.title}, ${formatDay(b.start)}`).join('; ') || 'None'], ['Overdue invoices', overdue.map((i) => `${i.number}, ${(i.clientId as any)?.name ?? ''}, ${pkr(i.totalPKR - i.advancePaidPKR)}`).join('; ') || 'None'],
  ]
  const ideas = await generate(digestPrompt, { facts: rows.map(([k, v]) => `${k}: ${v}`).join('\n') })
  return { rows, focus: ideas?.focus ?? [] }
}
export async function sendDigest() {
  const { rows, focus } = await weeklyDigest()
  const { brandName } = await getSettings()
  return notifyOwner({ template: 'digest', subject: `Your week at ${brandName ?? 'SBN Visuals'}`, heading: 'Your week', body: focus.length ? focus : ['Here is where things stand.'], rows, action: { label: 'Open the dashboard', url: `${env.CLIENT_URL[0]}/admin` } })
}
