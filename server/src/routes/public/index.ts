import { Router } from 'express'
import type { Types } from 'mongoose'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { limit } from '../../middleware/rateLimit.js'
import {
  Booking, BUDGETS, ClientLogo, Event, EVENT_NAMES, Faq, Gear, getSettings, Moodboard, Package, Project, PROJECT_TYPES, RATIOS,
  Service, Subscriber, Testimonial,
} from '../../models/index.js'
import { aiAvailable } from '../../services/ai/budget.js'
import { createLead } from '../../services/leads/index.js'
import { notifyOwner } from '../../services/mail/index.js'
import { hashIp, randomToken } from '../../utils/crypto.js'
import { DAY_MS, daysBetween, karachiDay } from '../../utils/dates.js'
import { badRequest, notFound, ok, wrap } from '../../utils/http.js'
import { email, id, required, text } from '../../utils/schemas.js'

export const publicRouter = Router()
publicRouter.use(limit(1, 240))

const cache = (seconds: number) => `public, max-age=${seconds}, stale-while-revalidate=${seconds * 10}`
const MEDIA = 'url posterUrl resourceType format width height duration alt caption variants'
const CARD = '-clientId -stats -deletedAt -updatedAt'
const cards = (filter: object) => Project.find({ ...filter, status: 'published' }).select(CARD).populate('cover reel', MEDIA)

publicRouter.get('/settings', wrap(async (_req, res) => {
  const s = (await getSettings().then((doc) => doc.populate('showreel showreelVertical portrait seo.ogImage', MEDIA))).toObject({ flattenMaps: true }) as any
  const { ai: _ai, key: _key, paymentNote: _note, replySamples: _samples, deletedAt: _d, createdAt: _c, updatedAt: _u, _id, ...shown } = s
  res.set('Cache-Control', cache(30))
  ok(res, { ...shown, aiEnabled: await aiAvailable() })
}))

const listQuery = z.object({
  type: z.enum(PROJECT_TYPES).optional(), tag: text(60).optional(), ratio: z.enum(RATIOS).optional(),
  featured: z.enum(['true', 'false']).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(60).default(24),
})
publicRouter.get('/projects', wrap(async (req, res) => {
  const q = listQuery.parse(req.query)
  const filter = {
    ...(q.type && { type: q.type }), ...(q.tag && { tags: q.tag }), ...(q.ratio && { aspectRatios: q.ratio }), ...(q.featured && { featured: q.featured === 'true' }),
  }
  const [items, total] = await Promise.all([
    cards(filter).sort({ order: 1, createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Project.countDocuments({ ...filter, status: 'published' }),
  ])
  res.set('Cache-Control', cache(30))
  ok(res, { items, total, page: q.page, pages: Math.ceil(total / q.limit) })
}))

publicRouter.get('/projects/:slug', wrap(async (req, res) => {
  const project = await Project.findOneAndUpdate({ slug: String(req.params.slug), status: 'published' }, { $inc: { 'stats.views': 1 } }, { timestamps: false })
    .select(CARD).populate('cover reel stills grade.before grade.after seo.ogImage', MEDIA).lean()
  if (!project) throw notFound('Project')
  ok(res, project)
}))

const list = (path: string, load: () => Promise<unknown>) =>
  publicRouter.get(path, wrap(async (_req, res) => {
    res.set('Cache-Control', cache(60))
    ok(res, await load())
  }))
const HIDE = '-deletedAt -createdAt -updatedAt'
list('/services', () => Service.find({ isActive: true }).select(`${HIDE} -margin`).sort({ order: 1 }).lean())
list('/packages', () => Package.find({ isActive: true }).select(HIDE).sort({ tier: 1, order: 1 }).lean())
list('/gear', () => Gear.find({ isActive: true }).select(HIDE).sort({ order: 1 }).lean())
list('/faqs', () => Faq.find({ isActive: true }).select(HIDE).sort({ order: 1 }).lean())
list('/testimonials', () => Testimonial.find({ isApproved: true }).select(HIDE).sort({ order: 1 }).lean())
list('/client-logos', () => ClientLogo.find({ isActive: true }).select(HIDE).populate('logo', MEDIA).sort({ order: 1 }).lean())

export async function blockedDays(): Promise<string[]> {
  const now = new Date()
  const bookings = await Booking.find({ status: 'confirmed', end: { $gte: now }, start: { $lte: new Date(now.getTime() + 365 * DAY_MS) } }).select('start end').lean()
  return [...new Set(bookings.flatMap((b) => daysBetween(b.start, b.end)))].sort()
}
publicRouter.get('/availability', wrap(async (_req, res) => ok(res, { blocked: await blockedDays() })))

const strings = (max: number, each = 200) => z.array(text(each)).max(max).default([])
const briefSchema = z.object({
  objective: text(1000).default(''), audience: text(500).default(''), deliverables: strings(12), formats: strings(8), shotTypes: strings(12),
  references: strings(8, 500), timeline: text(300).default(''), rawInput: text(4000).default(''),
})
export const leadSchema = z.object({
  name: required(120, 'Your name'), email, phone: text(40).optional(), company: text(160).optional(), projectName: text(160).optional(),
  serviceSlug: text(120).optional(), packageTier: z.number().int().min(1).max(3).optional(), budgetRange: z.enum(BUDGETS).default('unsure'),
  shootDate: z.iso.date('Pick a valid date').optional(), locationCount: z.number().int().min(1).max(50).default(1), message: text(4000).optional(),
  brief: briefSchema.optional(), addOnNames: z.array(text(120)).max(10).default([]), sessionId: text(64).optional(),
  source: z.object({
    utmSource: text(120), utmMedium: text(120), utmCampaign: text(120), referrer: text(500), landingPath: text(300), intent: text(60),
  }).partial().optional(),
})

publicRouter.post('/leads', limit(60, 8, 'You have sent several enquiries. Please email or WhatsApp us instead'), wrap(async (req, res) => {
  // Honeypot: people never see this field. Answer normally so bots learn nothing.
  if (req.body?.website) return ok(res, { received: true }, 201)
  const input = leadSchema.parse(req.body)
  if (input.shootDate) {
    if (input.shootDate < karachiDay(new Date())) throw badRequest('That shoot date has passed')
    if ((await blockedDays()).includes(input.shootDate)) throw badRequest('That date is already booked, pick another')
  }
  await createLead({
    ...input, shootDate: input.shootDate ? new Date(`${input.shootDate}T00:00:00+05:00`) : undefined,
    brief: input.brief ? { ...input.brief, generatedAt: new Date() } : undefined,
  })
  ok(res, { received: true }, 201)
}))

publicRouter.post('/newsletter', limit(60, 5), wrap(async (req, res) => {
  const { email: address } = z.object({ email }).parse(req.body)
  const result = await Subscriber.updateOne({ email: address.toLowerCase() }, { $setOnInsert: { email: address.toLowerCase() } }, { upsert: true })
  if (result.upsertedCount) void notifyOwner({ template: 'newsletter', subject: 'New newsletter sign-up', heading: 'New newsletter sign-up', body: [address] })
  ok(res, { subscribed: true }, 201)
}))

const eventSchema = z.object({
  name: z.enum(EVENT_NAMES), path: text(300).optional(), projectId: id.optional(), serviceSlug: text(120).optional(), sessionId: text(64).optional(),
  meta: z.record(z.string().max(40), z.union([z.string().max(300), z.number(), z.boolean()])).refine((m) => Object.keys(m).length <= 10).optional(),
})
publicRouter.post('/events', limit(1, 90), wrap(async (req, res) => {
  // sendBeacon posts text/plain, which skips the CORS preflight.
  const input = eventSchema.parse(typeof req.body === 'string' ? JSON.parse(req.body) : req.body)
  await Event.create({ ...input, ip: hashIp(req.ip), userAgent: req.get('user-agent')?.slice(0, 300) })
  if (input.name === 'work_open' && input.projectId) await Project.updateOne({ _id: input.projectId }, { $inc: { 'stats.opens': 1 } }, { timestamps: false })
  res.status(204).end()
}))

publicRouter.post('/moodboard', limit(60, 20), wrap(async (req, res) => {
  const { projectIds, note } = z.object({ projectIds: z.array(id).min(1, 'Star at least one project first').max(30), note: text(500).optional() }).parse(req.body)
  const found = await Project.find({ _id: { $in: projectIds }, status: 'published' }).select('_id').lean()
  if (!found.length) throw badRequest('Those projects are no longer available')
  const valid = new Set(found.map((p) => String(p._id)))
  const board = await Moodboard.create({ slug: randomToken(8), projectIds: projectIds.filter((p) => valid.has(p)) as unknown as Types.ObjectId[], note })
  ok(res, { slug: board.slug, url: `${env.CLIENT_URL[0]}/moodboard/${board.slug}` }, 201)
}))

publicRouter.get('/moodboard/:slug', wrap(async (req, res) => {
  const board = await Moodboard.findOne({ slug: String(req.params.slug) }).lean()
  if (!board) throw notFound('Moodboard')
  const items = await cards({ _id: { $in: board.projectIds } }).lean()
  const order = board.projectIds.map(String)
  ok(res, { note: board.note, items: items.sort((a, b) => order.indexOf(String(a._id)) - order.indexOf(String(b._id))) })
}))
