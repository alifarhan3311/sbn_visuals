import { Router, type RequestHandler } from 'express'
import type { Model, PopulateOptions } from 'mongoose'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import { notFound, ok, wrap } from '../../utils/http.js'
import { id } from '../../utils/schemas.js'

type Doc = Record<string, any>
export interface CrudOptions {
  schema: z.ZodObject
  search?: string[]
  /** Query parameters that filter by exact match. */
  filters?: string[]
  sort?: Record<string, 1 | -1>
  populate?: PopulateOptions[]
  select?: string
  /** Adjust or reject input before it is saved. `current` is null when creating. */
  prepare?: (input: Doc, current: Doc | null, req: Parameters<RequestHandler>[0]) => Promise<Doc> | Doc
  /** Runs after create, update, delete and restore. */
  changed?: (doc: Doc, before: Doc | null) => Promise<unknown> | unknown
  reorder?: boolean
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const listQuery = z.object({
  q: z.string().trim().max(100).optional(), page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(200).default(50),
  deleted: z.enum(['true', 'false']).optional(),
}).loose()

/** List, read, create, update, soft delete, restore and reorder, all audited. */
export function crud(model: Model<any>, options: CrudOptions): Router {
  const router = Router()
  const name = model.modelName
  const load = (docId: unknown) => model.findOne({ _id: id.parse(docId) })
  const shown = (docId: unknown) => model.findOne({ _id: docId }).select(options.select ?? '').populate(options.populate ?? [])

  router.get('/', wrap(async (req, res) => {
    const q = listQuery.parse(req.query)
    const filter: Doc = {}
    if (q.deleted === 'true') filter.deletedAt = { $ne: null }
    for (const key of options.filters ?? []) {
      const value = q[key]
      if (typeof value !== 'string' || value === '') continue
      filter[key] = value === 'true' ? true : value === 'false' ? false : value
    }
    if (q.q && options.search) {
      const pattern = new RegExp(escapeRegex(q.q), 'i')
      filter.$or = options.search.map((key) => ({ [key]: pattern }))
    }
    const [items, total] = await Promise.all([
      model.find(filter).select(options.select ?? '').sort(options.sort ?? { order: 1, createdAt: -1 }).skip((q.page - 1) * q.limit).limit(q.limit).populate(options.populate ?? []).lean(),
      model.countDocuments(filter),
    ])
    ok(res, { items, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.limit)) })
  }))

  if (options.reorder) {
    router.post('/reorder', wrap(async (req, res) => {
      const { ids } = z.object({ ids: z.array(id).max(500) }).parse(req.body)
      await model.bulkWrite(ids.map((_id, order) => ({ updateOne: { filter: { _id }, update: { $set: { order } } } })))
      await audit(req, 'reorder', name, '', null, { ids })
      ok(res)
    }))
  }

  router.get('/:id', wrap(async (req, res) => {
    const doc = await shown(id.parse(req.params.id)).lean()
    if (!doc) throw notFound(name)
    ok(res, doc)
  }))

  router.post('/', wrap(async (req, res) => {
    const parsed = options.schema.parse(req.body) as Doc
    const input = options.prepare ? await options.prepare(parsed, null, req) : parsed
    const doc = await model.create(input)
    await audit(req, 'create', name, doc._id, null, doc)
    await options.changed?.(doc.toObject(), null)
    ok(res, await shown(doc._id).lean(), 201)
  }))

  router.patch('/:id', wrap(async (req, res) => {
    const doc = await load(req.params.id)
    if (!doc) throw notFound(name)
    const before = doc.toObject()
    const parsed = options.schema.partial().parse(req.body) as Doc
    // Zod fills defaults even for missing keys; an update may only touch what was sent.
    const sent = Object.fromEntries(Object.entries(parsed).filter(([key]) => key in req.body))
    doc.set(options.prepare ? await options.prepare(sent, before, req) : sent)
    await doc.save()
    await audit(req, 'update', name, doc._id, before, doc)
    await options.changed?.(doc.toObject(), before)
    ok(res, await shown(doc._id).lean())
  }))

  const setDeleted = (deletedAt: () => Date | null, action: string): RequestHandler => wrap(async (req, res) => {
    const doc = await model.findOneAndUpdate({ _id: id.parse(req.params.id), deletedAt: action === 'delete' ? null : { $ne: null } }, { deletedAt: deletedAt() }, { returnDocument: 'after' })
    if (!doc) throw notFound(name)
    await audit(req, action, name, doc._id)
    await options.changed?.(doc.toObject(), null)
    ok(res)
  })
  router.delete('/:id', setDeleted(() => new Date(), 'delete'))
  router.post('/:id/restore', setDeleted(() => null, 'restore'))
  return router
}
