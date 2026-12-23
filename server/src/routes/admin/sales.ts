import { Router } from 'express'
import { z } from 'zod'
import { audit } from '../../middleware/audit.js'
import { requireOwner } from '../../middleware/auth.js'
import { Booking, BUDGETS, Client, ClientProject, getSettings, Invoice, Lead, LEAD_STATUSES } from '../../models/index.js'
import { nextInvoiceNumber, recomputeBilled, totals } from '../../services/billing.js'
import { defaultStatus, portalLink } from '../../services/delivery.js'
import { sendMail } from '../../services/mail/index.js'
import { invoicePdf } from '../../services/pdf/index.js'
import { activePackages } from '../../services/quote/index.js'
import { formatDay, pkr } from '../../utils/dates.js'
import { badRequest, conflict, notFound, ok, wrap } from '../../utils/http.js'
import { email, id, optionalDate, optionalId, required, text } from '../../utils/schemas.js'
import { createMagicLink, sendMagicLink } from '../auth.js'
import { crud } from './crud.js'

export const salesRouter = Router()

// ── leads ──
const leads = Router()
const leadUpdate = z.object({
  name: required(120, 'Name'), email, phone: text(40).optional(), company: text(160).optional(), projectName: text(160).optional(), serviceSlug: text(120).optional(),
  packageTier: z.number().int().min(1).max(3).nullish(), budgetRange: z.enum(BUDGETS).default('unsure'), shootDate: optionalDate, locationCount: z.number().int().min(1).max(50).default(1),
  message: text(4000).optional(), status: z.enum(LEAD_STATUSES).default('new'), lostReason: text(500).optional(), followUpAt: optionalDate,
})

leads.get('/export.csv', wrap(async (_req, res) => {
  const rows = await Lead.find().sort({ createdAt: -1 }).lean()
  // A leading = + - or @ would run as a formula when the file is opened in Excel.
  const cell = (v: unknown) => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`
  const header = ['Created', 'Name', 'Company', 'Email', 'Phone', 'Service', 'Budget', 'Shoot date', 'Status', 'Score', 'Source', 'Campaign', 'Message']
  const body = rows.map((l) => [l.createdAt.toISOString(), l.name, l.company, l.email, l.phone, l.serviceSlug, l.budgetRange, l.shootDate?.toISOString().slice(0, 10), l.status, l.score, l.source?.utmSource, l.source?.utmCampaign, l.message].map(cell).join(','))
  res.type('text/csv').attachment('sbn-leads.csv').send(`\uFEFF${[header.map(cell).join(','), ...body].join('\r\n')}`)
}))

leads.patch('/:id/status', wrap(async (req, res) => {
  const input = z.object({ status: z.enum(LEAD_STATUSES), lostReason: text(500).optional() }).parse(req.body)
  const before = await Lead.findOneAndUpdate({ _id: id.parse(req.params.id) }, input).lean()
  if (!before) throw notFound('Lead')
  await audit(req, 'status', 'Lead', before._id, { status: before.status }, input)
  ok(res, input)
}))
leads.post('/:id/notes', wrap(async (req, res) => {
  const { body } = z.object({ body: required(2000, 'Note') }).parse(req.body)
  const lead = await Lead.findOneAndUpdate({ _id: id.parse(req.params.id) }, { $push: { notes: { body, author: req.admin!.id, authorName: req.admin!.name } } }, { returnDocument: 'after' })
  if (!lead) throw notFound('Lead')
  ok(res, lead.notes, 201)
}))
leads.post('/:id/email', wrap(async (req, res) => {
  const input = z.object({ subject: required(200, 'Subject'), body: required(6000, 'Message') }).parse(req.body)
  const lead = await Lead.findOne({ _id: id.parse(req.params.id) })
  if (!lead) throw notFound('Lead')
  const settings = await getSettings()
  const status = await sendMail({ to: lead.email, template: 'lead-reply', replyTo: settings.email ?? undefined, subject: input.subject, heading: input.subject, body: input.body.split(/\n{2,}/) })
  if (status === 'failed') throw badRequest('The email could not be sent. Check the mail settings')
  if (lead.status === 'new') lead.status = 'contacted'
  lead.notes.push({ body: `Emailed: ${input.subject}`, author: req.admin!.id as never, authorName: req.admin!.name })
  await lead.save()
  await audit(req, 'email', 'Lead', lead._id, null, { subject: input.subject, status })
  ok(res, { status })
}))
leads.post('/:id/estimate/approve', wrap(async (req, res) => {
  const input = z.object({ minPKR: z.number().int().min(0), maxPKR: z.number().int().min(0), approved: z.boolean().default(true) }).refine((v) => v.maxPKR >= v.minPKR, 'The top of the range must not be below the bottom').parse(req.body)
  const lead = await Lead.findOne({ _id: id.parse(req.params.id) })
  if (!lead) throw notFound('Lead')
  const before = lead.toObject().estimate
  lead.set({ 'estimate.minPKR': input.minPKR, 'estimate.maxPKR': input.maxPKR, 'estimate.approvedByAdmin': input.approved })
  await lead.save()
  await audit(req, 'approve-estimate', 'Lead', lead._id, { estimate: before }, { estimate: lead.toObject().estimate })
  ok(res, lead.estimate)
}))
leads.post('/:id/convert', wrap(async (req, res) => {
  const input = z.object({ title: required(160, 'Project title'), invite: z.boolean().default(true), bookShoot: z.boolean().default(false) }).parse(req.body)
  const lead = await Lead.findOne({ _id: id.parse(req.params.id) })
  if (!lead) throw notFound('Lead')
  if (lead.convertedProjectId) throw conflict('This lead has already been converted')
  if (input.bookShoot && !lead.shootDate) throw badRequest('Set a shoot date before booking it')
  const pkg = (await activePackages()).find((p) => p.tier === lead.packageTier)

  let client = await Client.findOne({ email: lead.email }).setOptions({ withDeleted: true })
  if (client) client.set({ deletedAt: null, portalEnabled: client.portalEnabled || input.invite })
  else client = new Client({ name: lead.name, company: lead.company, email: lead.email, phone: lead.phone, source: 'lead', portalEnabled: input.invite })
  await client.save()
  const project = await ClientProject.create({
    clientId: client._id, title: input.title, description: lead.brief?.objective || lead.message, packageTier: lead.packageTier,
    revisionsIncluded: pkg?.revisionsIncluded ?? 2, stageHistory: [{ stage: 'pre-pro', by: req.admin!.name }], statusSummary: { text: defaultStatus({ stage: 'pre-pro' }), generatedAt: new Date() },
  })
  if (input.bookShoot) {
    await Booking.create({ clientId: client._id, leadId: lead._id, clientProjectId: project._id, title: `Shoot: ${input.title}`, start: lead.shootDate!, end: lead.shootDate!, status: 'tentative' })
  }
  lead.set({ status: 'won', convertedClientId: client._id, convertedProjectId: project._id })
  await lead.save()
  await audit(req, 'convert', 'Lead', lead._id, null, { clientId: client._id, projectId: project._id })
  const mail = input.invite ? await sendMagicLink(client, 'invite') : null
  ok(res, { clientId: client._id, projectId: project._id, mail }, 201)
}))
leads.get('/:id/duplicates', wrap(async (req, res) => {
  const lead = await Lead.findOne({ _id: id.parse(req.params.id) }).lean()
  if (!lead) throw notFound('Lead')
  const same = [{ email: lead.email }, ...(lead.phone ? [{ phone: lead.phone }] : [])]
  ok(res, await Lead.find({ _id: { $ne: lead._id }, $or: same }).select('name email status createdAt').limit(20).lean())
}))
leads.use(crud(Lead, { schema: leadUpdate, search: ['name', 'email', 'company', 'phone', 'message'], filters: ['status', 'serviceSlug'], sort: { createdAt: -1 } }))
salesRouter.use('/leads', leads)

// ── clients ──
const clients = Router()
clients.post('/:id/invite', wrap(async (req, res) => {
  const client = await Client.findOneAndUpdate({ _id: id.parse(req.params.id) }, { portalEnabled: true }, { returnDocument: 'after' })
  if (!client) throw notFound('Client')
  const status = await sendMagicLink(client, 'invite')
  await audit(req, 'invite', 'Client', client._id)
  ok(res, { status })
}))
/** The link itself, to pass on by WhatsApp. It signs in whoever opens it, so only an owner can make one. */
clients.post('/:id/link', requireOwner, wrap(async (req, res) => {
  const client = await Client.findOneAndUpdate({ _id: id.parse(req.params.id) }, { portalEnabled: true }, { returnDocument: 'after' })
  if (!client) throw notFound('Client')
  const url = await createMagicLink(client._id, 'invite')
  await audit(req, 'link', 'Client', client._id)
  ok(res, { url })
}))
clients.post('/:id/sign-out', wrap(async (req, res) => {
  const client = await Client.findOneAndUpdate({ _id: id.parse(req.params.id) }, { $inc: { sessionVersion: 1 } })
  if (!client) throw notFound('Client')
  await audit(req, 'sign-out', 'Client', client._id)
  ok(res)
}))
clients.use(crud(Client, {
  schema: z.object({
    name: required(120, 'Name'), company: text(160).optional(), email, phone: text(40).optional(), whatsapp: text(40).optional(), notes: text(4000).optional(),
    tags: z.array(text(40)).max(20).default([]), portalEnabled: z.boolean().default(false), source: z.enum(['lead', 'referral', 'manual']).default('manual'),
  }),
  search: ['name', 'company', 'email', 'phone', 'tags'], sort: { createdAt: -1 },
}))
salesRouter.use('/clients', clients)

// ── bookings ──
const bookingSchema = z.object({
  title: required(160, 'Title'), clientId: optionalId, leadId: optionalId, clientProjectId: optionalId, start: z.coerce.date(), end: z.coerce.date(), allDay: z.boolean().default(true),
  location: text(300).optional(), crew: z.array(text(120)).max(40).default([]), gear: z.array(text(120)).max(60).default([]),
  status: z.enum(['tentative', 'confirmed', 'completed', 'cancelled']).default('tentative'), notes: text(4000).optional(),
  callSheet: z.object({ body: text(20_000).optional() }).optional(),
  /** Set after the admin has seen the conflict warning and wants the booking anyway. */
  allowConflict: z.boolean().default(false),
})
salesRouter.get('/bookings/range', wrap(async (req, res) => {
  const { from, to } = z.object({ from: z.coerce.date(), to: z.coerce.date() }).parse(req.query)
  ok(res, await Booking.find({ start: { $lte: to }, end: { $gte: from } }).populate('clientId', 'name').sort({ start: 1 }).limit(500).lean())
}))
salesRouter.use('/bookings', crud(Booking, {
  schema: bookingSchema, search: ['title', 'location'], filters: ['status', 'clientId', 'clientProjectId'], sort: { start: 1 }, populate: [{ path: 'clientId', select: 'name email' }],
  prepare: async ({ allowConflict, ...input }, current) => {
    const next = { ...current, ...input } as z.infer<typeof bookingSchema>
    if (next.end < next.start) throw badRequest('The end is before the start')
    const moved = !current || 'start' in input || 'end' in input || 'status' in input
    if (moved && !allowConflict && ['tentative', 'confirmed'].includes(next.status)) {
      // Whole-day bookings are stored as midnight to midnight, so a shared day counts as a clash.
      const clash = await Booking.findOne({ _id: { $ne: current?._id }, status: { $in: ['tentative', 'confirmed'] }, start: { $lte: next.end }, end: { $gte: next.start } }).lean()
      if (clash) throw conflict(`Already booked: ${clash.title}, ${formatDay(clash.start)} (${clash.status})`, { bookingId: clash._id })
    }
    if (input.callSheet) input.callSheet = { ...current?.callSheet, ...input.callSheet }
    return input
  },
}))

// ── invoices ──
const invoiceSchema = z.object({
  clientId: id, clientProjectId: optionalId, discountPKR: z.number().int().min(0).default(0), advancePercent: z.number().min(0).max(100).default(50), advancePaidPKR: z.number().int().min(0).default(0),
  items: z.array(z.object({ description: required(300, 'Description'), qty: z.number().positive().max(10_000), unitPricePKR: z.number().int().min(0).max(1_000_000_000) })).min(1, 'Add at least one line').max(60),
  status: z.enum(['draft', 'sent', 'partial', 'paid', 'void']).default('draft'), issuedAt: optionalDate, dueAt: optionalDate, paymentNote: text(1000).optional(),
})
async function loadInvoicePdf(invoiceId: string) {
  const invoice = await Invoice.findOne({ _id: invoiceId }).lean()
  const client = invoice && (await Client.findOne({ _id: invoice.clientId }).setOptions({ withDeleted: true }).lean())
  if (!invoice || !client) throw notFound('Invoice')
  return { invoice, client, pdf: await invoicePdf(invoice, client, await getSettings()) }
}
export { loadInvoicePdf }

const invoices = Router()
invoices.get('/:id/pdf', wrap(async (req, res) => {
  const { invoice, pdf } = await loadInvoicePdf(id.parse(req.params.id))
  res.type('application/pdf').set('Content-Disposition', `inline; filename="${invoice.number}.pdf"`).send(pdf)
}))
invoices.post('/:id/send', wrap(async (req, res) => {
  const { invoice, client, pdf } = await loadInvoicePdf(id.parse(req.params.id))
  if (invoice.status === 'void') throw badRequest('A void invoice cannot be sent')
  const status = await sendMail({
    to: client.email, template: 'invoice', subject: `Invoice ${invoice.number} from SBN Visuals`, heading: `Invoice ${invoice.number}`, body: [`${client.name}, your invoice is attached.`, invoice.paymentNote ?? ''].filter(Boolean),
    rows: [['Total', pkr(invoice.totalPKR)], ['Due', formatDay(invoice.dueAt)]], attachments: [{ filename: `${invoice.number}.pdf`, content: pdf }],
    ...(client.portalEnabled ? { action: { label: 'View in your project room', url: portalLink('/invoices') } } : {}),
  })
  if (status === 'failed') throw badRequest('The email could not be sent. Check the mail settings')
  await Invoice.updateOne({ _id: invoice._id }, { issuedAt: invoice.issuedAt ?? new Date(), ...(invoice.status === 'draft' ? { status: 'sent' } : {}) })
  await recomputeBilled(invoice.clientId)
  await audit(req, 'send', 'Invoice', invoice._id)
  ok(res, { status })
}))
invoices.use(crud(Invoice, {
  schema: invoiceSchema, search: ['number'], filters: ['status', 'clientId', 'clientProjectId'], sort: { createdAt: -1 },
  populate: [{ path: 'clientId', select: 'name company email' }, { path: 'clientProjectId', select: 'title' }],
  prepare: async (input, current) => {
    if (current?.status === 'paid' && input.items) throw badRequest('A paid invoice cannot be changed. Void it and issue a new one')
    if (!current) {
      input.number = await nextInvoiceNumber()
      input.paymentNote ||= (await getSettings()).paymentNote
    }
    if (input.items || 'discountPKR' in input) Object.assign(input, totals(input.items ?? current!.items, input.discountPKR ?? current?.discountPKR ?? 0))
    if (input.status && input.status !== 'draft' && !current?.issuedAt && !input.issuedAt) input.issuedAt = new Date()
    if (input.status === 'paid') {
      input.paidAt = current?.paidAt ?? new Date()
      input.advancePaidPKR = input.totalPKR ?? current?.totalPKR
    }
    return input
  },
  changed: (doc) => recomputeBilled(doc.clientId),
}))
salesRouter.use('/invoices', invoices)
