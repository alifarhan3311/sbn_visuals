import { Router } from 'express'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import { limit } from '../../middleware/rateLimit.js'
import { requireOwner } from '../../middleware/auth.js'
import { Booking, Client, getSettings, OutreachDraft } from '../../models/index.js'
import { embedAll } from '../../services/ai/embeddings.js'
import * as ai from '../../services/ai/features.js'
import { draftOutreach, pricingCheck, sendDigest, weeklyDigest } from '../../services/insight/index.js'
import { sendMail } from '../../services/mail/index.js'
import { textPdf } from '../../services/pdf/index.js'
import { badRequest, notFound, ok, wrap } from '../../utils/http.js'
import { id, required, text } from '../../utils/schemas.js'

/** Helpers for the team. Each one drafts or suggests; saving and sending stay with a person. */
export const assistRouter = Router()
const paid = limit(10, 40)
const param = (req: { params: Record<string, unknown> }) => id.parse(req.params.id)

assistRouter.post('/media/:id/ai-metadata', paid, wrap(async (req, res) => ok(res, await ai.mediaMetadata(param(req), z.object({ title: text(160).optional(), type: text(40).optional() }).parse(req.body)))))

assistRouter.post('/leads/:id/reply-draft', paid, wrap(async (req, res) => ok(res, await ai.replyDraft(param(req)))))
assistRouter.post('/leads/:id/document', paid, wrap(async (req, res) => ok(res, await ai.leadDocument(param(req), z.object({ kind: z.enum(['treatment', 'shot-plan']) }).parse(req.body).kind))))
assistRouter.get('/leads/:id/pricing-check', wrap(async (req, res) => {
  const { amount } = z.object({ amount: z.coerce.number().min(0) }).parse(req.query)
  const lead = await ai.loadLead(param(req))
  ok(res, await pricingCheck(amount, lead, lead.convertedProjectId))
}))
/** Turns edited text into a PDF with the studio's header. */
assistRouter.post('/documents/pdf', wrap(async (req, res) => {
  const input = z.object({ title: required(160, 'Title'), body: required(20_000, 'Text') }).parse(req.body)
  res.type('application/pdf').send(await textPdf(input.title, input.body, await getSettings()))
}))

assistRouter.post('/bookings/:id/call-sheet', paid, wrap(async (req, res) => ok(res, await ai.callSheet(param(req)))))
assistRouter.get('/bookings/:id/call-sheet.pdf', wrap(async (req, res) => {
  const booking = await Booking.findOne({ _id: param(req) }).lean()
  if (!booking) throw notFound('Booking')
  if (!booking.callSheet?.body) throw badRequest('Save a call sheet first')
  res.type('application/pdf').set('Content-Disposition', 'inline; filename="call-sheet.pdf"').send(await textPdf(`Call sheet: ${booking.title}`, booking.callSheet.body, await getSettings()))
}))

assistRouter.post('/client-projects/:id/status-summary', paid, wrap(async (req, res) => ok(res, await ai.statusLine(param(req)))))
assistRouter.post('/deliverables/:id/change-summary', paid, wrap(async (req, res) => ok(res, await ai.changeSummary(param(req)))))
assistRouter.post('/deliverables/:id/subtitles', paid, wrap(async (req, res) => {
  const made = await ai.makeSubtitles(param(req))
  await audit(req, 'subtitles', 'Deliverable', req.params.id, null, { languages: made.map((m) => m.lang), by: 'AI' })
  ok(res, made)
}))
assistRouter.post('/deliverables/:id/cutdowns', paid, wrap(async (req, res) => ok(res, await ai.cutdowns(param(req)))))
assistRouter.post('/review/:id/tasks', paid, wrap(async (req, res) => ok(res, await ai.commentTasks(param(req)))))

// ── check-ins with quiet clients ──
assistRouter.get('/outreach', wrap(async (_req, res) => ok(res, await OutreachDraft.find({ status: 'draft' }).sort({ createdAt: -1 }).limit(100).populate('clientId', 'name company email phone whatsapp').lean())))
assistRouter.post('/outreach/refresh', paid, wrap(async (_req, res) => ok(res, { made: await draftOutreach() })))
assistRouter.patch('/outreach/:id', wrap(async (req, res) => {
  const input = z.object({ subject: required(160, 'Subject'), body: required(4000, 'Message'), status: z.enum(['dismissed']) }).partial().parse(req.body)
  const draft = await OutreachDraft.findOneAndUpdate({ _id: param(req), status: 'draft' }, input, { returnDocument: 'after' })
  if (!draft) throw notFound('Draft')
  ok(res, draft)
}))
/** `email` sends it; `whatsapp` only records that the admin sent it from their own phone. */
assistRouter.post('/outreach/:id/send', wrap(async (req, res) => {
  const { via } = z.object({ via: z.enum(['email', 'whatsapp']) }).parse(req.body)
  const draft = await OutreachDraft.findOneAndUpdate({ _id: param(req), status: 'draft' }, { status: 'sent', sentAt: new Date() }, { returnDocument: 'after' })
  const client = draft && (await Client.findOne({ _id: draft.clientId }))
  if (!draft || !client) throw notFound('Draft')
  const status = via === 'email' ? await sendMail({ to: client.email, template: 'outreach', replyTo: (await getSettings()).email ?? undefined, subject: draft.subject!, heading: draft.subject!, body: draft.body!.split(/\n{2,}/) }) : 'sent'
  if (status === 'failed') {
    await OutreachDraft.updateOne({ _id: draft._id }, { status: 'draft', sentAt: null })
    throw badRequest('The email could not be sent. Check the mail settings')
  }
  client.lastOutreachAt = new Date()
  await client.save()
  await audit(req, 'outreach', 'Client', client._id, null, { via, subject: draft.subject })
  ok(res, { status })
}))

assistRouter.get('/digest', wrap(async (_req, res) => ok(res, await weeklyDigest())))
assistRouter.post('/digest', requireOwner, limit(60, 5), wrap(async (_req, res) => { await sendDigest(); ok(res) }))
assistRouter.post('/embeddings', requireOwner, limit(60, 5), wrap(async (_req, res) => ok(res, { embedded: await embedAll() })))
