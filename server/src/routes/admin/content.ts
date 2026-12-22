import { Router } from 'express'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import {
  ClientLogo, ClientProject, Deliverable, Faq, Gear, Media, Package, Project, PROJECT_TYPES, RATIOS, type Ref, Service, Settings, Testimonial,
} from '../../models/index.js'
import { embedDocument } from '../../services/ai/embeddings.js'
import { buildUrls, signUpload, verifyUploadResult } from '../../services/media/index.js'
import { badRequest, conflict, notFound, ok, wrap } from '../../utils/http.js'
import { id, link, optionalId, required, slug, slugify, text } from '../../utils/schemas.js'
import { crud, listQuery } from './crud.js'

export const contentRouter = Router()

const lines = z.array(text(300)).max(40).default([])
const order = z.number().int().default(0)
const isActive = z.boolean().default(true)
const mediaPopulate = (paths: string[]) => paths.map((path) => ({ path }))

// ── projects ──
const projectSchema = z.object({
  title: required(160, 'Title'), slug: z.union([slug, z.literal('')]).optional(), clientName: text(160).optional(), clientId: optionalId,
  summary: text(600).optional(), brief: text(4000).optional(), role: lines, credits: z.array(z.object({ name: text(120), role: text(120) })).max(60).default([]),
  type: z.enum(PROJECT_TYPES).default('brand-film'), categories: lines, tags: lines, year: z.number().int().min(1990).max(2100).nullish(),
  durationSeconds: z.number().min(0).max(100_000).nullish(), aspectRatios: z.array(z.enum(RATIOS)).max(3).default([]),
  cover: optionalId, reel: optionalId, stills: z.array(id).max(60).default([]), grade: z.object({ before: optionalId, after: optionalId }).optional(),
  featured: z.boolean().default(false), order, status: z.enum(['draft', 'published', 'archived']).default('draft'), isPlaceholder: z.boolean().default(false),
  seo: z.object({ title: text(120).optional(), description: text(300).optional(), ogImage: optionalId }).optional(),
})

async function freeSlug(wanted: string, exceptId?: Ref): Promise<string> {
  const base = slugify(wanted)
  const taken = new Set((await Project.find({ slug: new RegExp(`^${base}(-\\d+)?$`), _id: { $ne: exceptId } }).setOptions({ withDeleted: true }).select('slug').lean()).map((p) => p.slug))
  if (!taken.has(base)) return base
  let n = 2
  while (taken.has(`${base}-${n}`)) n++
  return `${base}-${n}`
}

const projects = Router()
projects.post('/:id/publish', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['draft', 'published', 'archived']).default('published') }).parse(req.body)
  const before = await Project.findOneAndUpdate({ _id: id.parse(req.params.id) }, { status })
  if (!before) throw notFound('Project')
  await audit(req, 'publish', 'Project', before._id, { status: before.status }, { status })
  ok(res, { status })
}))
projects.post('/:id/duplicate', wrap(async (req, res) => {
  const source = await Project.findOne({ _id: id.parse(req.params.id) }).lean()
  if (!source) throw notFound('Project')
  const { _id, createdAt: _c, updatedAt: _u, stats: _s, ...rest } = source
  const copy = await Project.create({ ...rest, title: `${source.title} (copy)`, slug: await freeSlug(`${source.slug}-copy`), status: 'draft', featured: false })
  await audit(req, 'duplicate', 'Project', copy._id, null, { from: String(_id) })
  ok(res, { _id: copy._id }, 201)
}))
projects.post('/:id/embed', wrap(async (req, res) => {
  if (!(await Project.exists({ _id: id.parse(req.params.id) }))) throw notFound('Project')
  ok(res, { embedded: await embedDocument('Project', String(req.params.id)) })
}))
projects.use(crud(Project, {
  schema: projectSchema, search: ['title', 'clientName', 'tags', 'summary'], filters: ['status', 'type', 'year', 'featured', 'aspectRatios'], reorder: true,
  populate: mediaPopulate(['cover', 'reel', 'stills', 'grade.before', 'grade.after', 'seo.ogImage']),
  prepare: async (input, current) => {
    if (!current || 'slug' in input) input.slug = await freeSlug(input.slug || input.title || current?.title, current?._id)
    return input
  },
  changed: (doc) => { if (!doc.deletedAt) void embedDocument('Project', String(doc._id)) },
}))
contentRouter.use('/projects', projects)

// ── site content ──
contentRouter.use('/services', crud(Service, {
  schema: z.object({
    name: required(120, 'Name'), slug, blurb: text(300).optional(), deliverables: lines, turnaround: text(80).optional(), icon: text(60).optional(),
    params: z.array(z.object({ label: text(20), value: z.number().min(0).max(100) })).max(5).default([]), margin: z.enum(['low', 'normal', 'high']).default('normal'), order, isActive,
  }),
  search: ['name', 'blurb'], reorder: true, changed: (doc) => { if (!doc.deletedAt) void embedDocument('Service', String(doc._id)) },
}))
const price = z.number().int('Whole rupees only').min(0).max(100_000_000)
contentRouter.use('/packages', crud(Package, {
  schema: z.object({
    name: required(80, 'Name'), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), startingPricePKR: price, includes: lines, excludes: lines,
    revisionsIncluded: z.number().int().min(0).max(50).default(2), deliveryDays: z.number().int().min(1).max(365).default(14), locationsIncluded: z.number().int().min(1).max(50).default(1),
    addOns: z.array(z.object({ name: required(80, 'Add-on name'), pricePKR: price, description: text(200).default(''), serviceSlugs: lines })).max(20).default([]),
    isPlaceholderPricing: z.boolean().default(true), order, isActive,
  }),
  search: ['name'], sort: { tier: 1, order: 1 }, reorder: true,
}))
contentRouter.use('/gear', crud(Gear, {
  schema: z.object({ category: z.enum(['camera', 'lens', 'light', 'audio', 'grade', 'other']), name: required(120, 'Name'), note: text(160).optional(), order, isActive }),
  search: ['name', 'note'], filters: ['category'], reorder: true,
}))
contentRouter.use('/faqs', crud(Faq, {
  schema: z.object({ question: required(300, 'Question'), answer: required(2000, 'Answer'), order, isActive }),
  search: ['question', 'answer'], reorder: true, changed: (doc) => { if (!doc.deletedAt) void embedDocument('Faq', String(doc._id)) },
}))
contentRouter.use('/testimonials', crud(Testimonial, {
  schema: z.object({ clientName: required(120, 'Name'), company: text(120).optional(), body: required(1500, 'Quote'), rating: z.number().int().min(1).max(5).nullish(), projectId: optionalId, isApproved: z.boolean().default(false), order }),
  search: ['clientName', 'company', 'body'], filters: ['isApproved'], reorder: true,
}))
contentRouter.use('/client-logos', crud(ClientLogo, {
  schema: z.object({ name: required(120, 'Name'), logo: optionalId, url: link.optional(), order, isActive }), search: ['name'], reorder: true, populate: mediaPopulate(['logo']),
}))

// ── media ──
/** Looked up live rather than stored on the file, so it can never be out of date. */
export async function mediaUsage(mediaId: Ref): Promise<{ model: string; docId: string; title: string }[]> {
  const any = (paths: string[]): Record<string, Ref> => ({ $or: paths.map((p) => ({ [p]: mediaId })) })
  const [p, s, l, d, cp] = await Promise.all([
    Project.find(any(['cover', 'reel', 'stills', 'grade.before', 'grade.after', 'seo.ogImage'])).select('title').lean(),
    Settings.find(any(['showreel', 'showreelVertical', 'portrait', 'seo.ogImage'])).select('_id').lean(),
    ClientLogo.find({ logo: mediaId }).select('name').lean(),
    Deliverable.find({ media: mediaId }).select('label version').lean(),
    ClientProject.find({ assets: mediaId }).select('title').lean(),
  ])
  return [
    ...p.map((x) => ({ model: 'Project', docId: String(x._id), title: x.title })), ...s.map((x) => ({ model: 'Settings', docId: String(x._id), title: 'Site settings' })),
    ...l.map((x) => ({ model: 'ClientLogo', docId: String(x._id), title: x.name })), ...d.map((x) => ({ model: 'Deliverable', docId: String(x._id), title: x.label || `v${x.version}` })),
    ...cp.map((x) => ({ model: 'ClientProject', docId: String(x._id), title: x.title })),
  ]
}

export const signSchema = z.object({ filename: required(300, 'File name'), bytes: z.number().int().positive(), access: z.enum(['public', 'private']).default('public') })
export const uploadedSchema = z.object({
  provider: z.enum(['cloudinary', 'local']), publicId: required(300), version: z.number().optional(), signature: required(200), bytes: z.number().int().nonnegative(),
  resourceType: z.enum(['image', 'video', 'raw']), format: text(12).default(''), access: z.enum(['public', 'private']).default('public'),
  width: z.number().nullish(), height: z.number().nullish(), duration: z.number().nullish(), originalName: text(300).optional(), alt: text(300).optional(),
})

/** Records a file the browser has already put in storage. */
export async function registerUpload(body: unknown, access?: 'private', uploadedBy?: string) {
  const input = uploadedSchema.parse(body)
  if (!verifyUploadResult(input)) throw badRequest('That upload could not be verified')
  const isPrivate = input.publicId.includes('private')
  if (access && !isPrivate) throw badRequest('That upload could not be verified')
  const { version, signature: _signature, ...rest } = input
  const media = { ...rest, access: isPrivate ? ('private' as const) : ('public' as const) }
  return Media.create({ ...media, ...buildUrls({ ...media, version }), uploadedBy } as never)
}

const media = Router()
media.get('/', wrap(async (req, res) => {
  const q = listQuery.extend({ type: z.enum(['image', 'video', 'raw']).optional(), unused: z.string().optional() }).parse(req.query)
  const filter: Record<string, Ref> = {
    access: 'public', ...(q.type && { resourceType: q.type }),
    ...(q.q && { $or: ['alt', 'originalName', 'caption', 'aiGenerated.tags', 'publicId'].map((k) => ({ [k]: new RegExp(q.q!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') })) }),
  }
  const [items, total] = await Promise.all([Media.find(filter).sort({ createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(), Media.countDocuments(filter)])
  ok(res, { items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) })
}))
media.post('/sign', wrap((req, res) => ok(res, signUpload(signSchema.parse(req.body)))))
media.post('/', wrap(async (req, res) => {
  const doc = await registerUpload(req.body, undefined, req.admin!.id)
  await audit(req, 'upload', 'Media', doc._id, null, { publicId: doc.publicId })
  ok(res, doc, 201)
}))
media.get('/:id', wrap(async (req, res) => {
  const doc = await Media.findOne({ _id: id.parse(req.params.id) }).lean()
  if (!doc) throw notFound('Media')
  ok(res, { ...doc, usedIn: await mediaUsage(String(doc._id)) })
}))
media.patch('/:id', wrap(async (req, res) => {
  const input = z.object({ alt: text(300), caption: text(500), posterUrl: link }).partial().parse(req.body)
  const before = await Media.findOneAndUpdate({ _id: id.parse(req.params.id) }, input).lean()
  if (!before) throw notFound('Media')
  await audit(req, 'update', 'Media', before._id, before, { ...before, ...input })
  ok(res, { ...before, ...input })
}))
media.delete('/:id', wrap(async (req, res) => {
  const mediaId = id.parse(req.params.id)
  const usedIn = await mediaUsage(mediaId)
  if (usedIn.length) throw conflict(`In use by ${usedIn.map((u) => u.title).join(', ')}. Remove it there first`, usedIn)
  // The file itself stays in storage, so this can be undone.
  const doc = await Media.findOneAndUpdate({ _id: mediaId }, { deletedAt: new Date() })
  if (!doc) throw notFound('Media')
  await audit(req, 'delete', 'Media', doc._id)
  ok(res)
}))
media.post('/:id/restore', wrap(async (req, res) => {
  const doc = await Media.findOneAndUpdate({ _id: id.parse(req.params.id), deletedAt: { $ne: null } }, { deletedAt: null })
  if (!doc) throw notFound('Media')
  await audit(req, 'restore', 'Media', doc._id)
  ok(res)
}))
contentRouter.use('/media', media)
