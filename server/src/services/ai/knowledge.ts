import { Booking, Faq, Gear, getSettings, Package, Project, Service } from '../../models/index.js'
import { DAY_MS, daysBetween, pkr } from '../../utils/dates.js'
import { nearest } from './embeddings.js'

const CARD = '-clientId -stats -deletedAt -updatedAt'
const MEDIA = 'url posterUrl resourceType format width height duration alt caption variants'
const STOP = new Set('the and for with that this want need like some your our you are was from have would looking video videos film films shoot chahiye mujhe hamein apne apni hai hain liye wala wali'.split(' '))

export async function projectsByIds(ids: unknown[]) {
  const items = await Project.find({ _id: { $in: ids as never[] }, status: 'published' }).select(CARD).populate('cover reel', MEDIA).lean()
  const at = new Map(ids.map((v, i) => [String(v), i]))
  return items.sort((a, b) => at.get(String(a._id))! - at.get(String(b._id))!)
}

/** Word matching over title, type, tags and summary, best first. Works with AI off. */
export async function textSearch(query: string, limit = 8) {
  const words = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [])].filter((w) => !STOP.has(w)).slice(0, 12)
  if (!words.length) return []
  const all = await Project.find({ status: 'published' }).select('title type tags summary clientName').lean()
  return all.map((p) => {
    const strong = `${p.title} ${p.type} ${p.tags.join(' ')}`.toLowerCase()
    const weak = `${p.summary ?? ''} ${p.clientName ?? ''}`.toLowerCase()
    const hits = words.filter((w) => strong.includes(w) || weak.includes(w) || (w.length > 4 && w.endsWith('s') && strong.includes(w.slice(0, -1))))
    return { _id: p._id, hits, score: hits.reduce((s, w) => s + (strong.includes(w) ? 2 : 1), 0) }
  }).filter((p) => p.score > 0).sort((a, b) => b.score - a.score).slice(0, limit)
}

export const projectFacts = (p: { _id: unknown; title: string; type?: string | null; summary?: string | null; tags?: string[]; year?: number | null; isPlaceholder?: boolean | null }) =>
  `id ${p._id}: "${p.title}", ${p.type}${p.year ? `, ${p.year}` : ''}. ${p.summary ?? ''} Tags: ${(p.tags ?? []).join(', ')}.${p.isPlaceholder ? ' (Demo entry, not real client work.)' : ''}`

const packageFacts = (p: any) =>
  `Package ${p.name}: starts at ${pkr(p.startingPricePKR)}${p.isPlaceholderPricing ? ' (indicative)' : ''}. Includes: ${p.includes.join('; ')}. Not included: ${p.excludes.join('; ') || 'none listed'}. ${p.revisionsIncluded} revision rounds, delivery in ${p.deliveryDays} days, ${p.locationsIncluded} location(s). Add-ons: ${p.addOns.map((a: any) => `${a.name} ${pkr(a.pricePKR)}`).join('; ')}.`

/** Everything the front desk may say, straight from the database. */
export async function siteFacts(question = '', sessionId?: string): Promise<string> {
  const now = new Date()
  const [settings, services, packages, gear, faqCount, bookings] = await Promise.all([
    getSettings(), Service.find({ isActive: true }).sort({ order: 1 }).lean(), Package.find({ isActive: true }).sort({ tier: 1 }).lean(), Gear.find({ isActive: true }).sort({ order: 1 }).limit(60).lean(),
    Faq.countDocuments({ isActive: true }), Booking.find({ status: 'confirmed', end: { $gte: now }, start: { $lte: new Date(now.getTime() + 90 * DAY_MS) } }).select('start end').lean(),
  ])
  const [faqIds, projectIds] = await Promise.all([faqCount > 25 && question ? nearest('Faq', question, 12, sessionId) : null, question ? textSearch(question, 5).then((r) => (r.length ? r.map((p) => p._id) : nearest('Project', question, 5, sessionId))) : null])
  const faqs = await Faq.find({ isActive: true, ...(faqIds && { _id: { $in: faqIds } }) }).sort({ order: 1 }).limit(25).lean()
  const projects = projectIds?.length ? await projectsByIds(projectIds) : []
  const taken = [...new Set(bookings.flatMap((b) => daysBetween(b.start, b.end)))].sort()
  return [
    `Studio: ${settings.brandName}. Director and colorist: ${settings.ownerName}. Phone ${settings.phone}. Email ${settings.email}. Address: ${settings.address}.`,
    ...services.map((s) => `Service ${s.name} (slug ${s.slug}): ${s.blurb ?? ''} You get: ${s.deliverables.join('; ')}.${s.turnaround ? ` Turnaround: ${s.turnaround}.` : ''}`), ...packages.map(packageFacts),
    gear.length ? `Gear: ${gear.map((g) => g.name).join(', ')}.` : '', ...faqs.map((f) => `Q: ${f.question} A: ${f.answer}`), ...projects.map((p) => `Portfolio ${projectFacts(p as never).replace(/^id \w+: /, '')}`),
    `Today is ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Karachi' })}. Shoot dates already taken in the next 90 days: ${taken.join(', ') || 'none'}.`,
  ].filter(Boolean).join('\n')
}
export async function serviceFacts() {
  return (await Service.find({ isActive: true }).sort({ order: 1 }).lean()).map((s) => `Service "${s.name}", slug ${s.slug}: ${s.blurb ?? ''}`).join('\n')
}
