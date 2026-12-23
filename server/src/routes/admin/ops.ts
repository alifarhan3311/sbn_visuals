import { Router } from 'express'
import QRCode from 'qrcode'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import { requireOwner } from '../../middleware/auth.js'
import {
  AiUsage, AuditLog, Booking, ClientProject, Deliverable, Event, getSettings, Invoice, Lead, LEAD_STATUSES, MailLog, Media, Message, Project, ReviewComment, SECTIONS, SETTINGS_MEDIA, STAGES, User,
} from '../../models/index.js'
import { aiState } from '../../services/ai/budget.js'
import { hashPassword, verifyPassword } from '../../utils/crypto.js'
import { DAY_MS, karachiDay } from '../../utils/dates.js'
import { badRequest, conflict, notFound, ok, wrap } from '../../utils/http.js'
import { email, id, link, optionalId, required, text } from '../../utils/schemas.js'
import { checkTotp, newTotpSecret, totpUri } from '../../utils/totp.js'
import { listQuery } from './crud.js'

export const opsRouter = Router()

const monthStart = () => new Date(`${karachiDay(new Date()).slice(0, 7)}-01T00:00:00+05:00`)
const countBy = async (model: { aggregate: (p: any[]) => Promise<{ _id: string; n: number }[]> }, field: string, match: object = {}) =>
  Object.fromEntries((await model.aggregate([{ $match: { deletedAt: null, ...match } }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])).map((r) => [r._id, r.n]))

opsRouter.get('/dashboard', wrap(async (_req, res) => {
  const now = new Date()
  const [newLeads, pipeline, stages, pendingApprovals, openComments, bookings, paid, topProjects, ai, unread, followUps] = await Promise.all([
    Lead.countDocuments({ createdAt: { $gte: new Date(now.getTime() - 7 * DAY_MS) } }), countBy(Lead as never, 'status'), countBy(ClientProject as never, 'stage', { isArchived: { $ne: true } }),
    Deliverable.countDocuments({ status: 'in-review' }), ReviewComment.countDocuments({ status: 'open' }),
    Booking.find({ status: { $in: ['tentative', 'confirmed'] }, end: { $gte: now }, start: { $lte: new Date(now.getTime() + 7 * DAY_MS) } }).sort({ start: 1 }).select('title start end status location').lean(),
    Invoice.find({ status: 'paid', paidAt: { $gte: monthStart() } }).select('totalPKR').lean(),
    Project.find({ 'stats.opens': { $gt: 0 } }).sort({ 'stats.opens': -1 }).limit(5).select('title stats').lean(), aiState(), Message.countDocuments({ authorType: 'client', readAt: null }),
    Lead.find({ followUpAt: { $lte: now }, status: { $in: ['new', 'contacted', 'quoted'] } }).select('name followUpAt').limit(10).lean(),
  ])
  ok(res, {
    newLeads, pipeline: LEAD_STATUSES.map((s) => ({ key: s, count: pipeline[s] ?? 0 })), stages: STAGES.map((s) => ({ key: s, count: stages[s] ?? 0 })), pendingApprovals, openComments, bookings,
    revenuePKR: paid.reduce((sum, i) => sum + i.totalPKR, 0), topProjects, ai, unread, followUps,
  })
}))

opsRouter.get('/analytics', wrap(async (req, res) => {
  const { range } = z.object({ range: z.coerce.number().int().min(1).max(365).default(30) }).parse(req.query)
  const since = new Date(Date.now() - range * DAY_MS)
  const [events, daily, visitors, leads, sources, services, works] = await Promise.all([
    countBy(Event as never, 'name', { createdAt: { $gte: since } }),
    Event.aggregate<{ _id: string; n: number }>([{ $match: { createdAt: { $gte: since }, name: 'page_view' } }, { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: 'Asia/Karachi' } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Event.distinct('sessionId', { createdAt: { $gte: since } }).then((ids) => ids.length),
    Lead.find({ createdAt: { $gte: since } }).select('status').lean(),
    Lead.aggregate<{ _id: string | null; n: number }>([{ $match: { createdAt: { $gte: since }, deletedAt: null } }, { $group: { _id: '$source.utmSource', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Lead.aggregate<{ _id: string | null; n: number }>([{ $match: { createdAt: { $gte: since }, deletedAt: null } }, { $group: { _id: '$serviceSlug', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }]),
    Event.aggregate<{ _id: string; n: number; title: string[] }>([{ $match: { createdAt: { $gte: since }, name: 'work_open', projectId: { $ne: null } } }, { $group: { _id: '$projectId', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }, { $lookup: { from: 'projects', localField: '_id', foreignField: '_id', as: 'p' } }, { $project: { n: 1, title: '$p.title' } }]),
  ])
  const counts = new Map(daily.map((d) => [d._id, d.n]))
  ok(res, {
    visitors, events,
    daily: Array.from({ length: range }, (_, i) => karachiDay(new Date(Date.now() - (range - 1 - i) * DAY_MS))).map((day) => ({ day, views: counts.get(day) ?? 0 })),
    funnel: [['Visitors', visitors], ['Opened a project', events.work_open ?? 0], ['Started a brief', events.brief_started ?? 0], ['Sent an enquiry', leads.length], ['Won', leads.filter((l) => l.status === 'won').length]].map(([label, count]) => ({ label, count })),
    sources: sources.map((s) => ({ label: s._id ?? 'Direct or unknown', count: s.n })), services: services.map((s) => ({ label: s._id ?? 'Not picked', count: s.n })), works: works.map((w) => ({ label: w.title[0] ?? 'Deleted project', count: w.n })),
  })
}))

const paged = async (model: any, query: unknown, filter: object = {}) => {
  const q = listQuery.parse(query)
  const [items, total] = await Promise.all([model.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(), model.countDocuments(filter)])
  return { items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) }
}

opsRouter.get('/ai-usage', requireOwner, wrap(async (req, res) => {
  const since = new Date(Date.now() - 30 * DAY_MS)
  const byFeature = await AiUsage.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: '$feature', calls: { $sum: 1 }, failed: { $sum: { $cond: ['$ok', 0, 1] } }, tokens: { $sum: { $add: [{ $ifNull: ['$promptTokens', 0] }, { $ifNull: ['$completionTokens', 0] }] } }, costUsd: { $sum: '$costUsd' }, latencyMs: { $avg: '$latencyMs' } } },
    { $sort: { tokens: -1 } },
  ])
  ok(res, { state: await aiState(), byFeature, log: await paged(AiUsage, req.query) })
}))
opsRouter.get('/audit', requireOwner, wrap(async (req, res) => ok(res, await paged(AuditLog, req.query))))
opsRouter.get('/mail-log', requireOwner, wrap(async (req, res) => ok(res, await paged(MailLog, req.query))))

// ── settings ──
const settingsSchema = z.object({
  brandName: required(80, 'Brand name'), ownerName: text(120), ownerTitle: text(120), tagline: text(160), phone: text(40),
  whatsapp: text(20).regex(/^\d*$/, 'Digits only, starting with the country code, e.g. 923001234567'), email, address: text(300), mapsUrl: link,
  geo: z.object({ lat: z.number().min(-90).max(90).nullish(), lng: z.number().min(-180).max(180).nullish() }), socials: z.array(z.object({ platform: required(40, 'Platform'), url: link })).max(12),
  showreel: optionalId, showreelVertical: optionalId, portrait: optionalId, deckPdfUrl: link, sectionOrder: z.array(z.enum(SECTIONS)).refine((s) => new Set(s).size === SECTIONS.length && s.length === SECTIONS.length, 'Every section must appear once'),
  sectionVisibility: z.partialRecord(z.enum(SECTIONS), z.boolean()), announcement: z.object({ text: text(200).optional(), isActive: z.boolean(), href: link.optional() }), seo: z.object({ title: text(120).optional(), description: text(300).optional(), ogImage: optionalId }),
  maintenanceMode: z.boolean(), paymentNote: text(1000), replySamples: z.array(text(3000)).max(8), ai: z.object({ enabled: z.boolean(), dailyTokenBudget: z.number().int().min(0).max(1e9) }),
}).partial()
const MEDIA_FIELDS = SETTINGS_MEDIA.join(' ')
opsRouter.get('/settings', wrap(async (_req, res) => ok(res, { ...(await (await getSettings()).populate(MEDIA_FIELDS)).toObject({ flattenMaps: true }), aiState: await aiState() })))
opsRouter.put('/settings', requireOwner, wrap(async (req, res) => {
  const { ai, ...input } = settingsSchema.parse(req.body)
  const settings = await getSettings()
  const before = settings.toObject({ flattenMaps: true })
  settings.set(input)
  if (ai) settings.set({ 'ai.enabled': ai.enabled, 'ai.dailyTokenBudget': ai.dailyTokenBudget })
  await settings.save()
  await audit(req, 'update', 'Settings', settings._id, before, settings.toObject({ flattenMaps: true }))
  ok(res, (await settings.populate(MEDIA_FIELDS)).toObject({ flattenMaps: true }))
}))

// ── hero pictures and gallery ─ content, so editors can change it too ──
const files = z.array(id).max(200).refine((list) => new Set(list).size === list.length, 'The same file is listed twice')
const homepageSchema = z.object({ heroImages: files.max(8, 'Up to 8 pictures'), galleryWedding: files, galleryCorporate: files }).partial()
const homepage = async (settings: Awaited<ReturnType<typeof getSettings>>) => {
  const { heroImages, galleryWedding, galleryCorporate } = (await settings.populate(MEDIA_FIELDS)).toObject()
  return { heroImages, galleryWedding, galleryCorporate }
}
opsRouter.get('/homepage', wrap(async (_req, res) => ok(res, await homepage(await getSettings()))))
opsRouter.put('/homepage', wrap(async (req, res) => {
  const input = homepageSchema.parse(req.body)
  const settings = await getSettings()
  const before = Object.fromEntries(Object.keys(input).map((k) => [k, settings.get(k)]))
  const heroIds = input.heroImages ?? []
  if (heroIds.length && (await Media.countDocuments({ _id: { $in: heroIds }, resourceType: 'image', access: 'public' })) !== heroIds.length) throw badRequest('Hero pictures must be images from the media library')
  const shown = [...(input.galleryWedding ?? []), ...(input.galleryCorporate ?? [])]
  if (shown.length && (await Media.countDocuments({ _id: { $in: shown }, resourceType: { $in: ['image', 'video'] }, access: 'public' })) !== new Set(shown).size) throw badRequest('The gallery takes images and videos from the media library')
  settings.set(input)
  await settings.save()
  await audit(req, 'update', 'Homepage', settings._id, before, input)
  ok(res, await homepage(settings))
}))

// ── own account ──
opsRouter.post('/account/password', wrap(async (req, res) => {
  const input = z.object({ current: z.string().max(200), next: z.string().min(10, 'Use at least 10 characters').max(200) }).parse(req.body)
  const user = (await User.findOne({ _id: req.admin!.id }).select('+passwordHash +sessions'))!
  if (!(await verifyPassword(input.current, user.passwordHash))) throw badRequest('Your current password is wrong')
  user.passwordHash = await hashPassword(input.next)
  user.set('sessions', user.sessions.filter((s) => s.id === req.admin!.sessionId))
  await user.save()
  await audit(req, 'password', 'User', user._id)
  ok(res)
}))
opsRouter.post('/account/2fa/setup', wrap(async (req, res) => {
  const user = (await User.findOne({ _id: req.admin!.id }))!
  if (user.twoFactorEnabled) throw conflict('Two-step sign-in is already on')
  const secret = newTotpSecret()
  user.set('twoFactorSecret', secret)
  await user.save()
  ok(res, { secret, qr: await QRCode.toDataURL(totpUri(secret, user.email), { margin: 1, width: 220 }) })
}))
opsRouter.post('/account/2fa', wrap(async (req, res) => {
  const { enable, code } = z.object({ enable: z.boolean(), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code') }).parse(req.body)
  const user = (await User.findOne({ _id: req.admin!.id }).select('+twoFactorSecret +twoFactorStep'))!
  const step = user.twoFactorSecret ? checkTotp(user.twoFactorSecret, code) : null
  if (step === null) throw badRequest('That code is not right')
  user.set(enable ? { twoFactorEnabled: true, twoFactorStep: step } : { twoFactorEnabled: false, twoFactorSecret: undefined, twoFactorStep: undefined })
  await user.save()
  await audit(req, enable ? '2fa-on' : '2fa-off', 'User', user._id)
  ok(res, { twoFactorEnabled: enable })
}))

// ── users (owner only) ──
const users = Router()
users.use(requireOwner)
const publicUser = (u: any) => ({ _id: u._id, name: u.name, email: u.email, role: u.role, isActive: u.isActive, twoFactorEnabled: u.twoFactorEnabled, lastLoginAt: u.lastLoginAt, sessions: (u.sessions ?? []).map((s: any) => ({ id: s.id, ip: s.ip, userAgent: s.userAgent, createdAt: s.createdAt, lastSeenAt: s.lastSeenAt })) })
users.get('/', wrap(async (_req, res) => ok(res, (await User.find().select('+sessions').sort({ createdAt: 1 }).lean()).map(publicUser))))
users.post('/', wrap(async (req, res) => {
  const input = z.object({ name: required(120, 'Name'), email, role: z.enum(['owner', 'editor']).default('editor'), password: z.string().min(10, 'Use at least 10 characters').max(200) }).parse(req.body)
  const user = await User.create({ name: input.name, email: input.email, role: input.role, passwordHash: await hashPassword(input.password) })
  await audit(req, 'create', 'User', user._id, null, { name: user.name, email: user.email, role: user.role })
  ok(res, publicUser(user), 201)
}))
users.patch('/:id', wrap(async (req, res) => {
  const input = z.object({ name: required(120, 'Name'), role: z.enum(['owner', 'editor']), isActive: z.boolean() }).partial().parse(req.body)
  const userId = id.parse(req.params.id)
  if (userId === req.admin!.id && (input.isActive === false || input.role === 'editor')) throw badRequest('You cannot remove your own owner access')
  const before = await User.findOneAndUpdate({ _id: userId }, { ...input, ...(input.isActive === false ? { sessions: [] } : {}) })
  if (!before) throw notFound('User')
  await audit(req, 'update', 'User', userId, { name: before.name, role: before.role, isActive: before.isActive }, { name: before.name, role: before.role, isActive: before.isActive, ...input })
  ok(res)
}))
users.delete('/:id/sessions/:sessionId', wrap(async (req, res) => {
  const result = await User.updateOne({ _id: id.parse(req.params.id) }, { $pull: { sessions: { id: String(req.params.sessionId) } } })
  if (!result.modifiedCount) throw notFound('Session')
  await audit(req, 'force-logout', 'User', req.params.id)
  ok(res)
}))
opsRouter.use('/users', users)
