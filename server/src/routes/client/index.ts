import { Router } from 'express'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { requireClient } from '../../middleware/auth.js'
import { limit } from '../../middleware/rateLimit.js'
import { Booking, Client, ClientProject, Deliverable, getSettings, Invoice, Media, Message, ReviewComment } from '../../models/index.js'
import { generate } from '../../services/ai/client.js'
import { cleanUserText } from '../../services/ai/guard.js'
import { clarifyPrompt } from '../../services/ai/prompts/clarify.js'
import { defaultStatus, downloadGate, finalFileUrl, withPlayback } from '../../services/delivery.js'
import { notifyOwner } from '../../services/mail/index.js'
import { playbackUrl, signUpload } from '../../services/media/index.js'
import { AppError, badRequest, conflict, notFound, ok, wrap } from '../../utils/http.js'
import { id, required } from '../../utils/schemas.js'
import { registerUpload, signSchema } from '../admin/content.js'
import { loadInvoicePdf } from '../admin/sales.js'

export const clientRouter = Router()
clientRouter.use(limit(1, 200), requireClient, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })

type Req = Parameters<Parameters<typeof wrap>[0]>[0]

/** Every lookup goes through these two, so a client can only ever reach their own work. */
async function ownProject(req: Req, projectId: unknown) {
  const project = await ClientProject.findOne({ _id: id.parse(projectId), clientId: req.client!.id, isArchived: { $ne: true } })
  if (!project) throw notFound('Project')
  return project
}
async function ownDeliverable(req: Req, deliverableId: unknown) {
  const deliverable = await Deliverable.findOne({ _id: id.parse(deliverableId) })
  if (!deliverable) throw notFound('Version')
  return { deliverable, project: await ownProject(req, String(deliverable.clientProjectId)) }
}
const adminLink = (path: string) => `${env.CLIENT_URL[0]}/admin${path}`

const projectCard = (p: any) => ({
  _id: p._id, title: p.title, description: p.description, stage: p.stage, stageHistory: p.stageHistory, expectedDeliveryAt: p.expectedDeliveryAt, revisionsIncluded: p.revisionsIncluded,
  revisionsUsed: p.revisionsUsed, status: p.statusSummary?.text || defaultStatus(p),
})
const versionCard = (d: any) => ({
  _id: d._id, version: d.version, label: d.label, status: d.status, posterUrl: d.posterUrl, durationSeconds: d.durationSeconds, notesFromTeam: d.notesFromTeam, changeSummary: d.changeSummary?.text,
  approvedAt: d.approvedAt, createdAt: d.createdAt, subtitles: (d.subtitles ?? []).filter((s: any) => s.srt).map((s: any) => s.lang), burnedIn: (d.subtitles ?? []).filter((s: any) => s.burnedInUrl).map((s: any) => s.lang),
})
const comment = (c: any) => ({ _id: c._id, authorType: c.authorType, authorName: c.authorName, timecodeSeconds: c.timecodeSeconds, timecodeDisplay: c.timecodeDisplay, body: c.body, annotation: c.annotation, status: c.status, replies: c.replies, createdAt: c.createdAt })

clientRouter.get('/me', wrap(async (req, res) => {
  const [client, settings] = await Promise.all([Client.findOne({ _id: req.client!.id }).lean(), getSettings()])
  ok(res, { name: client!.name, company: client!.company, email: client!.email, studio: { name: settings.brandName, whatsapp: settings.whatsapp, phone: settings.phone, email: settings.email } })
}))

clientRouter.get('/projects', wrap(async (req, res) => {
  const projects = await ClientProject.find({ clientId: req.client!.id, isArchived: { $ne: true } }).sort({ createdAt: -1 }).lean()
  const waiting = await Deliverable.find({ clientProjectId: { $in: projects.map((p) => p._id) }, status: 'in-review' }).select('clientProjectId version').lean()
  ok(res, projects.map((p) => ({ ...projectCard(p), toReview: waiting.filter((d) => String(d.clientProjectId) === String(p._id)).length })))
}))

clientRouter.get('/projects/:id', wrap(async (req, res) => {
  const project = (await ownProject(req, req.params.id)).toObject()
  const [deliverables, assets, bookings] = await Promise.all([
    Deliverable.find({ clientProjectId: project._id }).sort({ version: -1 }).lean(), Media.find({ _id: { $in: project.assets } }).lean(),
    Booking.find({ clientProjectId: project._id, status: { $in: ['tentative', 'confirmed', 'completed'] } }).sort({ start: 1 }).lean(),
  ])
  ok(res, {
    ...projectCard(project), contract: project.contract?.terms ? { terms: project.contract.terms, acceptedAt: project.contract.acceptedAt, acceptedByEmail: project.contract.acceptedByEmail } : null,
    deliverables: await Promise.all(deliverables.map(async (d) => ({ ...versionCard(d), download: await downloadGate(d, project) }))),
    assets: assets.map((a) => ({ _id: a._id, name: a.originalName, bytes: a.bytes, resourceType: a.resourceType, url: playbackUrl(a) })),
    bookings: bookings.map((b) => ({ _id: b._id, title: b.title, start: b.start, end: b.end, allDay: b.allDay, location: b.location, crew: b.crew, status: b.status, callSheet: b.status === 'confirmed' ? b.callSheet?.body : undefined })),
    upsells: project.stage === 'complete' ? project.upsells : [],
  })
}))

clientRouter.post('/projects/:id/assets/sign', limit(60, 60), wrap(async (req, res) => {
  await ownProject(req, req.params.id)
  ok(res, signUpload({ ...signSchema.parse(req.body), access: 'private' }))
}))
clientRouter.post('/projects/:id/assets', wrap(async (req, res) => {
  const project = await ownProject(req, req.params.id)
  if (project.assets.length >= 100) throw badRequest('This project already has 100 files. Ask us to clear some')
  const media = await registerUpload(req.body, 'private')
  await ClientProject.updateOne({ _id: project._id }, { $push: { assets: media._id } })
  void notifyOwner({ template: 'asset', subject: `${req.client!.name} uploaded a file`, heading: `New file on ${project.title}`, body: [media.originalName ?? 'A file was uploaded.'], action: { label: 'Open the project', url: adminLink(`/delivery/${project._id}`) } })
  ok(res, { _id: media._id }, 201)
}))

clientRouter.post('/projects/:id/contract/accept', wrap(async (req, res) => {
  const { terms } = z.object({ accept: z.literal(true, 'Tick the box to accept'), terms: z.string() }).parse(req.body)
  const project = await ownProject(req, req.params.id)
  if (!project.contract?.terms) throw badRequest('There are no terms to accept yet')
  if (project.contract.acceptedAt) throw conflict('These terms are already accepted')
  // Acceptance only counts for the exact text the client was looking at.
  if (project.contract.terms !== terms) throw conflict('The terms have changed. Reload and read them again')
  project.set({ 'contract.acceptedAt': new Date(), 'contract.acceptedByEmail': req.client!.email, 'contract.acceptedIp': req.ip })
  await project.save()
  void notifyOwner({ template: 'contract', subject: `${req.client!.name} accepted the terms`, heading: `Terms accepted for ${project.title}`, body: [`Accepted by ${req.client!.email}.`] })
  ok(res, { acceptedAt: project.contract.acceptedAt })
}))
clientRouter.post('/projects/:id/upsell', wrap(async (req, res) => {
  const { name } = z.object({ name: required(120) }).parse(req.body)
  const project = await ownProject(req, req.params.id)
  const offer = project.upsells.find((u) => u.name === name)
  if (!offer) throw notFound('Offer')
  if (!offer.requestedAt) {
    offer.requestedAt = new Date()
    await project.save()
    void notifyOwner({ template: 'upsell', subject: `${req.client!.name} wants a quote: ${name}`, heading: `Quote request: ${name}`, body: [`From the completed project ${project.title}.`], action: { label: 'Open the project', url: adminLink(`/delivery/${project._id}`) } })
  }
  ok(res)
}))

// ── review room ──
clientRouter.get('/deliverables/:id', wrap(async (req, res) => {
  const { deliverable, project } = await ownDeliverable(req, req.params.id)
  const [versions, comments, media, download] = await Promise.all([
    Deliverable.find({ clientProjectId: project._id }).sort({ version: -1 }).select('version label status').lean(),
    ReviewComment.find({ deliverableId: deliverable._id }).sort({ timecodeSeconds: 1, createdAt: 1 }).lean(), withPlayback({ media: deliverable.media }), downloadGate(deliverable, project),
  ])
  ok(res, {
    ...versionCard(deliverable), media: media.media, versions, comments: comments.map(comment), download,
    project: { _id: project._id, title: project.title, revisionsIncluded: project.revisionsIncluded, revisionsUsed: project.revisionsUsed },
  })
}))
clientRouter.post('/deliverables/:id/approve', wrap(async (req, res) => {
  const { deliverable, project } = await ownDeliverable(req, req.params.id)
  if (deliverable.status === 'approved') return ok(res, { status: 'approved' })
  deliverable.set({ status: 'approved', approvedAt: new Date(), approvedByEmail: req.client!.email })
  await deliverable.save()
  void notifyOwner({ template: 'approved', subject: `Approved: ${project.title} ${deliverable.label}`, heading: `${req.client!.name} approved ${deliverable.label}`, body: [`${project.title} is ready for delivery. Switch on downloads when the final files are in place.`], action: { label: 'Open the project', url: adminLink(`/delivery/${project._id}`) } })
  ok(res, { status: 'approved' })
}))
clientRouter.post('/deliverables/:id/request-changes', wrap(async (req, res) => {
  const { deliverable, project } = await ownDeliverable(req, req.params.id)
  if (deliverable.status !== 'in-review') throw conflict(deliverable.status === 'approved' ? 'This version is already approved' : 'Changes were already requested on this version')
  const open = await ReviewComment.countDocuments({ deliverableId: deliverable._id, status: 'open' })
  if (!open) throw badRequest('Leave at least one comment so we know what to change')
  // Conditional update: a double click must not use up two revision rounds.
  const changed = await Deliverable.updateOne({ _id: deliverable._id, status: 'in-review' }, { status: 'changes-requested' })
  if (changed.modifiedCount) await ClientProject.updateOne({ _id: project._id }, { $inc: { revisionsUsed: 1 } })
  const used = project.revisionsUsed + 1
  void notifyOwner({ template: 'changes', subject: `Changes requested: ${project.title} ${deliverable.label}`, heading: `${req.client!.name} asked for changes`, body: [`${open} open comment${open === 1 ? '' : 's'} on ${deliverable.label}. Revision ${used} of ${project.revisionsIncluded}.`], action: { label: 'Open the review', url: adminLink(`/review?deliverable=${deliverable._id}`) } })
  ok(res, { status: 'changes-requested', revisionsUsed: used })
}))
clientRouter.get('/deliverables/:id/download', wrap(async (req, res) => {
  const { variant } = z.object({ variant: z.enum(['original', '4k', '1080', 'vertical', 'burned-en', 'burned-ur']).default('original') }).parse(req.query)
  const { deliverable, project } = await ownDeliverable(req, req.params.id)
  const gate = await downloadGate(deliverable, project)
  if (!gate.allowed) throw new AppError(403, 'DOWNLOAD_LOCKED', gate.reason!)
  const burned = variant.startsWith('burned-') ? (deliverable.subtitles.find((s) => variant.endsWith(s.lang!))?.burnedInUrl ?? undefined) : null
  const url = burned !== null ? burned : await finalFileUrl(deliverable._id, variant === 'original' ? undefined : variant)
  if (!url) throw notFound('File')
  ok(res, { url })
}))
clientRouter.get('/deliverables/:id/subtitles/:lang', wrap(async (req, res) => {
  const { deliverable, project } = await ownDeliverable(req, req.params.id)
  const gate = await downloadGate(deliverable, project)
  if (!gate.allowed) throw new AppError(403, 'DOWNLOAD_LOCKED', gate.reason!)
  const file = deliverable.subtitles.find((s) => s.lang === req.params.lang)
  if (!file?.srt) throw notFound('Subtitles')
  res.type('application/x-subrip').attachment(`${deliverable.label}-${file.lang}.srt`).send(file.srt)
}))

const point = z.tuple([z.number().min(0).max(1), z.number().min(0).max(1)])
const annotation = z.object({ type: z.enum(['rect', 'arrow', 'freehand']), points: z.array(point).min(2).max(500), color: z.string().regex(/^#[0-9a-f]{6}$/i) })
const clock = (s: number) => [Math.floor(s / 3600), Math.floor(s / 60) % 60, Math.floor(s) % 60].map((n) => String(n).padStart(2, '0')).join(':')

async function openForComments(req: Req, deliverableId: unknown) {
  const found = await ownDeliverable(req, deliverableId)
  if (found.deliverable.status === 'approved') throw conflict('This version is approved, so comments are closed')
  return found
}
async function ownComment(req: Req) {
  const found = await ReviewComment.findOne({ _id: id.parse(req.params.id) })
  if (!found) throw notFound('Comment')
  await openForComments(req, String(found.deliverableId))
  return found
}
/** Offers concrete wordings for a vague note. Empty when AI is off, and the note is then saved as written. */
clientRouter.post('/comments/clarify', limit(10, 40), wrap(async (req, res) => {
  const input = z.object({ deliverableId: id, body: required(2000, 'Comment'), timecodeSeconds: z.number().min(0) }).parse(req.body)
  await ownDeliverable(req, input.deliverableId)
  const words = input.body.trim().split(/\s+/).length
  const user = words > 14 ? '' : cleanUserText(input.body, 300)
  const result = user ? await generate(clarifyPrompt, { user, extra: `The comment is at ${Math.round(input.timecodeSeconds)} seconds.`, allowUserAmounts: true, verbatim: true, cache: true }) : null
  ok(res, { options: result?.isVague && result.options.length > 1 ? result.options : [] })
}))
clientRouter.post('/comments', limit(10, 120), wrap(async (req, res) => {
  const input = z.object({ deliverableId: id, timecodeSeconds: z.number().min(0).max(86_400), body: required(2000, 'Comment'), annotation: annotation.optional() }).parse(req.body)
  const { deliverable, project } = await openForComments(req, input.deliverableId)
  const first = !(await ReviewComment.exists({ deliverableId: deliverable._id }))
  const created = await ReviewComment.create({ ...input, authorType: 'client', authorName: req.client!.name, authorEmail: req.client!.email, timecodeDisplay: clock(input.timecodeSeconds) } as never)
  // One email when a review starts; the rest wait in the inbox.
  if (first) void notifyOwner({ template: 'review-started', subject: `${req.client!.name} started reviewing ${project.title}`, heading: `First comment on ${deliverable.label}`, body: [`${clock(input.timecodeSeconds)}: ${input.body}`], action: { label: 'Open the review', url: adminLink(`/review?deliverable=${deliverable._id}`) } })
  ok(res, comment(created), 201)
}))
clientRouter.patch('/comments/:id', wrap(async (req, res) => {
  const input = z.object({ body: required(2000, 'Comment'), status: z.enum(['open', 'resolved']) }).partial().parse(req.body)
  const found = await ownComment(req)
  if (input.body && found.authorType !== 'client') throw new AppError(403, 'FORBIDDEN', 'You can only edit your own comments')
  found.set({ ...input, ...(input.status && { resolvedBy: input.status === 'resolved' ? req.client!.name : null, resolvedAt: input.status === 'resolved' ? new Date() : null }) })
  await found.save()
  ok(res, comment(found))
}))
clientRouter.delete('/comments/:id', wrap(async (req, res) => {
  const found = await ownComment(req)
  if (found.authorType !== 'client') throw new AppError(403, 'FORBIDDEN', 'You can only delete your own comments')
  found.deletedAt = new Date()
  await found.save()
  ok(res)
}))
clientRouter.post('/comments/:id/replies', limit(10, 120), wrap(async (req, res) => {
  const { body } = z.object({ body: required(2000, 'Reply') }).parse(req.body)
  const found = await ownComment(req)
  found.replies.push({ authorType: 'client', authorName: req.client!.name, body, createdAt: new Date() })
  await found.save()
  ok(res, comment(found), 201)
}))

// ── invoices and messages ──
clientRouter.get('/invoices', wrap(async (req, res) => {
  ok(res, await Invoice.find({ clientId: req.client!.id, status: { $in: ['sent', 'partial', 'paid'] } }).select('number items subtotalPKR discountPKR totalPKR advancePercent advancePaidPKR status issuedAt dueAt paidAt paymentNote').sort({ issuedAt: -1 }).lean())
}))
clientRouter.get('/invoices/:id/pdf', wrap(async (req, res) => {
  const invoiceId = id.parse(req.params.id)
  if (!(await Invoice.exists({ _id: invoiceId, clientId: req.client!.id, status: { $in: ['sent', 'partial', 'paid'] } }))) throw notFound('Invoice')
  const { invoice, pdf } = await loadInvoicePdf(invoiceId)
  res.type('application/pdf').set('Content-Disposition', `inline; filename="${invoice.number}.pdf"`).send(pdf)
}))
clientRouter.get('/messages', wrap(async (req, res) => {
  const project = await ownProject(req, req.query.projectId)
  const messages = await Message.find({ clientProjectId: project._id }).sort({ createdAt: 1 }).limit(500).lean()
  await Message.updateMany({ clientProjectId: project._id, authorType: 'team', readAt: null }, { readAt: new Date() })
  ok(res, messages.map(({ _id, authorType, authorName, body, createdAt }) => ({ _id, authorType, authorName, body, createdAt })))
}))
clientRouter.post('/messages', limit(10, 60), wrap(async (req, res) => {
  const input = z.object({ projectId: id, body: required(4000, 'Message') }).parse(req.body)
  const project = await ownProject(req, input.projectId)
  const message = await Message.create({ clientProjectId: project._id, authorType: 'client', authorName: req.client!.name, body: input.body })
  void notifyOwner({ template: 'message', replyTo: req.client!.email, subject: `Message from ${req.client!.name}: ${project.title}`, heading: `${req.client!.name} on ${project.title}`, body: [input.body], action: { label: 'Reply in admin', url: adminLink(`/delivery/${project._id}`) } })
  ok(res, { _id: message._id }, 201)
}))
