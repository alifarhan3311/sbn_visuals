import { Router } from 'express'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import { ClientProject, Deliverable, Media, Message, ReviewComment, STAGES } from '../../models/index.js'
import { completionUpsells, defaultStatus, notifyClient, STAGE_LABEL, withPlayback } from '../../services/delivery.js'
import { playbackUrl } from '../../services/media/index.js'
import { notFound, ok, wrap } from '../../utils/http.js'
import { id, optionalDate, optionalId, required, text } from '../../utils/schemas.js'
import { crud } from './crud.js'

export const deliveryRouter = Router()

const projects = Router()
projects.get('/:id/workspace', wrap(async (req, res) => {
  const project = await ClientProject.findOne({ _id: id.parse(req.params.id) }).populate('clientId', 'name company email portalEnabled lastSeenAt').lean()
  if (!project) throw notFound('Project')
  const [deliverables, messages, assets] = await Promise.all([
    Deliverable.find({ clientProjectId: project._id }).sort({ version: -1 }).lean(),
    Message.find({ clientProjectId: project._id }).sort({ createdAt: 1 }).limit(500).lean(),
    Media.find({ _id: { $in: project.assets } }).lean(),
  ])
  const open = await ReviewComment.aggregate<{ _id: unknown; open: number; total: number }>([
    { $match: { deliverableId: { $in: deliverables.map((d) => d._id) }, deletedAt: null } },
    { $group: { _id: '$deliverableId', total: { $sum: 1 }, open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } } } },
  ])
  const counts = new Map(open.map((o) => [String(o._id), o]))
  await Message.updateMany({ clientProjectId: project._id, authorType: 'client', readAt: null }, { readAt: new Date() })
  ok(res, {
    project: { ...project, assets: assets.map((a) => ({ ...a, url: playbackUrl(a) })) }, messages,
    deliverables: await Promise.all(deliverables.map(async (d) => ({ ...(await withPlayback(d)), comments: { open: counts.get(String(d._id))?.open ?? 0, total: counts.get(String(d._id))?.total ?? 0 } }))),
  })
}))
projects.post('/:id/stage', wrap(async (req, res) => {
  const { stage } = z.object({ stage: z.enum(STAGES) }).parse(req.body)
  const project = await ClientProject.findOne({ _id: id.parse(req.params.id) })
  if (!project) throw notFound('Project')
  if (project.stage === stage) return ok(res, project)
  const before = project.stage
  project.stage = stage
  project.stageHistory.push({ stage, enteredAt: new Date(), by: req.admin!.name })
  project.set('statusSummary', { text: defaultStatus(project), generatedAt: new Date() })
  if (stage === 'complete' && !project.upsells.length) project.set('upsells', await completionUpsells())
  await project.save()
  await audit(req, 'stage', 'ClientProject', project._id, { stage: before }, { stage })
  void notifyClient(project._id, {
    template: 'stage', subject: `${project.title}: ${STAGE_LABEL[stage]}`, heading: stage === 'complete' ? `${project.title} is complete` : `${project.title} has moved to ${STAGE_LABEL[stage].toLowerCase()}`,
    body: [project.statusSummary?.text ?? ''],
  })
  ok(res, project)
}))
projects.post('/:id/messages', wrap(async (req, res) => {
  const { body } = z.object({ body: required(4000, 'Message') }).parse(req.body)
  const project = await ClientProject.findOne({ _id: id.parse(req.params.id) }).lean()
  if (!project) throw notFound('Project')
  const message = await Message.create({ clientProjectId: project._id, authorType: 'team', authorName: req.admin!.name, body })
  void notifyClient(project._id, { template: 'message', subject: `New message about ${project.title}`, heading: `New message about ${project.title}`, body: [body] })
  ok(res, message, 201)
}))
projects.use(crud(ClientProject, {
  schema: z.object({
    clientId: id, projectId: optionalId, title: required(160, 'Title'), description: text(4000).optional(), expectedDeliveryAt: optionalDate, packageTier: z.number().int().min(1).max(3).nullish(),
    revisionsIncluded: z.number().int().min(0).max(50).default(2), revisionsUsed: z.number().int().min(0).max(100).default(0), downloadBeforePayment: z.boolean().default(false),
    contract: z.object({ terms: text(20_000) }).optional(), statusSummary: z.object({ text: text(300) }).optional(), isArchived: z.boolean().default(false),
  }),
  search: ['title', 'description'], filters: ['stage', 'clientId', 'isArchived'], sort: { createdAt: -1 }, populate: [{ path: 'clientId', select: 'name company email' }],
  prepare: (input, current, req) => {
    if (!current) Object.assign(input, { stageHistory: [{ stage: 'pre-pro', by: req.admin!.name }], statusSummary: input.statusSummary ?? { text: defaultStatus({ stage: 'pre-pro', expectedDeliveryAt: input.expectedDeliveryAt }) } })
    if (input.contract) {
      // New terms need a new acceptance.
      const same = current?.contract?.terms === input.contract.terms
      input.contract = same ? current!.contract : { terms: input.contract.terms }
    }
    return input
  },
}))
deliveryRouter.use('/client-projects', projects)

// ── deliverables ──
const deliverableSchema = z.object({
  clientProjectId: id, label: text(120).optional(), media: id, notesFromTeam: text(4000).optional(), downloadEnabled: z.boolean().default(false),
  changeSummary: z.object({ text: text(2000) }).optional(),
})
deliveryRouter.post('/deliverables', wrap(async (req, res) => {
  const input = deliverableSchema.parse(req.body)
  const [project, media, latest] = await Promise.all([
    ClientProject.findOne({ _id: input.clientProjectId }).lean(), Media.findOne({ _id: input.media, resourceType: 'video' }).lean(),
    Deliverable.findOne({ clientProjectId: input.clientProjectId }).setOptions({ withDeleted: true }).sort({ version: -1 }).lean(),
  ])
  if (!project) throw notFound('Project')
  if (!media) throw notFound('Video')
  const version = (latest?.version ?? 0) + 1
  const deliverable = await Deliverable.create({ ...input, version, label: input.label || `v${version}`, posterUrl: media.posterUrl, durationSeconds: media.duration })
  await audit(req, 'create', 'Deliverable', deliverable._id, null, { version, project: project.title })
  void notifyClient(project._id, {
    template: 'new-version', subject: `${project.title}: version ${version} is ready to review`, heading: `Version ${version} is ready`,
    body: [input.notesFromTeam || 'Watch it in your review room and leave comments on the exact moment.'], label: 'Review this version', path: `/projects/${project._id}/review/${deliverable._id}`,
  })
  ok(res, deliverable, 201)
}))
deliveryRouter.get('/deliverables/:id', wrap(async (req, res) => {
  const deliverable = await Deliverable.findOne({ _id: id.parse(req.params.id) }).lean()
  if (!deliverable) throw notFound('Version')
  ok(res, { ...(await withPlayback(deliverable)), project: await ClientProject.findOne({ _id: deliverable.clientProjectId }).select('title').lean() })
}))
deliveryRouter.patch('/deliverables/:id', wrap(async (req, res) => {
  const input = z.object({ label: text(120), notesFromTeam: text(4000), downloadEnabled: z.boolean(), changeSummary: z.object({ text: text(2000) }) }).partial().parse(req.body)
  const deliverable = await Deliverable.findOne({ _id: id.parse(req.params.id) })
  if (!deliverable) throw notFound('Version')
  const before = deliverable.toObject()
  deliverable.set(input)
  await deliverable.save()
  await audit(req, 'update', 'Deliverable', deliverable._id, before, deliverable)
  if (input.downloadEnabled && !before.downloadEnabled) {
    void notifyClient(deliverable.clientProjectId, { template: 'download-ready', subject: 'Your final files are ready', heading: 'Your final files are ready', body: ['You can download every size from your project room.'], label: 'Get the files' })
  }
  ok(res, deliverable)
}))
/** Subtitle files made elsewhere. Automatic ones come from the AI layer. */
deliveryRouter.put('/deliverables/:id/subtitles', wrap(async (req, res) => {
  const { lang, srt } = z.object({ lang: z.enum(['en', 'ur']), srt: z.string().max(400_000).refine((s) => s === '' || /\d{2}:\d{2}:\d{2},\d{3} --> /.test(s), 'That does not look like an SRT file') }).parse(req.body)
  const deliverable = await Deliverable.findOne({ _id: id.parse(req.params.id) })
  if (!deliverable) throw notFound('Version')
  const rest = deliverable.toObject().subtitles.filter((s) => s.lang !== lang)
  deliverable.set('subtitles', srt ? [...rest, { lang, srt }] : rest)
  await deliverable.save()
  await audit(req, 'subtitles', 'Deliverable', deliverable._id, null, { lang })
  ok(res, deliverable.subtitles)
}))

// ── review inbox ──
deliveryRouter.get('/comments', wrap(async (req, res) => {
  const q = z.object({ status: z.enum(['open', 'resolved']).optional(), deliverableId: id.optional(), limit: z.coerce.number().int().min(1).max(500).default(200) }).parse(req.query)
  const comments = await ReviewComment.find({ ...(q.status && { status: q.status }), ...(q.deliverableId && { deliverableId: q.deliverableId }) })
    .sort(q.deliverableId ? { timecodeSeconds: 1 } : { createdAt: -1 }).limit(q.limit).lean()
  const deliverables = await Deliverable.find({ _id: { $in: comments.map((c) => c.deliverableId) } }).select('label version clientProjectId').populate('clientProjectId', 'title').lean()
  const byId = new Map(deliverables.map((d) => [String(d._id), d]))
  ok(res, comments.map((c) => ({ ...c, deliverable: byId.get(String(c.deliverableId)) })))
}))
deliveryRouter.post('/comments/:id/replies', wrap(async (req, res) => {
  const { body } = z.object({ body: required(2000, 'Reply') }).parse(req.body)
  const comment = await ReviewComment.findOneAndUpdate({ _id: id.parse(req.params.id) }, { $push: { replies: { authorType: 'team', authorName: req.admin!.name, body, createdAt: new Date() } } }, { returnDocument: 'after' })
  if (!comment) throw notFound('Comment')
  const deliverable = await Deliverable.findOne({ _id: comment.deliverableId }).lean()
  if (deliverable) {
    void notifyClient(deliverable.clientProjectId, {
      template: 'reply', subject: `Reply to your comment at ${comment.timecodeDisplay}`, heading: `Reply at ${comment.timecodeDisplay}`, body: [`You wrote: ${comment.body}`, body],
      label: 'Open the review', path: `/projects/${deliverable.clientProjectId}/review/${deliverable._id}`,
    })
  }
  ok(res, comment, 201)
}))
deliveryRouter.patch('/comments/:id', wrap(async (req, res) => {
  const { status } = z.object({ status: z.enum(['open', 'resolved']) }).parse(req.body)
  const done = status === 'resolved'
  const comment = await ReviewComment.findOneAndUpdate({ _id: id.parse(req.params.id) }, { status, resolvedBy: done ? req.admin!.name : null, resolvedAt: done ? new Date() : null }, { returnDocument: 'after' })
  if (!comment) throw notFound('Comment')
  ok(res, comment)
}))
