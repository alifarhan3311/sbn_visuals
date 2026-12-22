import { Schema } from 'mongoose'
import { defineModel, ObjectId, oneOf } from './base.js'

export const LEAD_STATUSES = ['new', 'contacted', 'quoted', 'won', 'lost'] as const
export const BUDGETS = ['under-100k', '100k-250k', '250k-500k', '500k-1m', 'over-1m', 'unsure'] as const

export const briefFields = {
  objective: String, audience: String, deliverables: [String], formats: [String], shotTypes: [String],
  references: [String], timeline: String, rawInput: String, generatedAt: Date, model: String,
}

const leadSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, lowercase: true, trim: true, required: true },
  phone: String,
  company: String,
  projectName: String,
  serviceSlug: String,
  packageTier: Number,
  budgetRange: oneOf(BUDGETS, 'unsure'),
  shootDate: Date,
  locationCount: { type: Number, default: 1 },
  message: String,
  brief: { type: new Schema(briefFields, { _id: false }), default: undefined },
  estimate: {
    minPKR: Number, maxPKR: Number, confidence: oneOf(['low', 'medium', 'high']), rationale: String,
    approvedByAdmin: { type: Boolean, default: false },
  },
  recommendedAddOns: [{ _id: false, name: String, pricePKR: Number, reason: String }],
  score: { type: Number, default: 0 },
  scoreFactors: [String],
  status: oneOf(LEAD_STATUSES, 'new'),
  lostReason: String,
  source: { utmSource: String, utmMedium: String, utmCampaign: String, referrer: String, landingPath: String, intent: String },
  sessionId: String,
  notes: [{ body: String, author: { type: ObjectId, ref: 'User' }, authorName: String, createdAt: { type: Date, default: Date.now } }],
  convertedClientId: { type: ObjectId, ref: 'Client' },
  convertedProjectId: { type: ObjectId, ref: 'ClientProject' },
  followUpAt: Date,
})
leadSchema.index({ status: 1, createdAt: -1 })
leadSchema.index({ score: -1 })
leadSchema.index({ email: 1 })
export const Lead = defineModel('Lead', leadSchema)

const bookingSchema = new Schema({
  clientId: { type: ObjectId, ref: 'Client' },
  leadId: { type: ObjectId, ref: 'Lead' },
  clientProjectId: { type: ObjectId, ref: 'ClientProject' },
  title: { type: String, required: true },
  start: { type: Date, required: true },
  end: { type: Date, required: true },
  allDay: { type: Boolean, default: true },
  location: String,
  crew: [String],
  gear: [String],
  status: oneOf(['tentative', 'confirmed', 'completed', 'cancelled'], 'tentative'),
  callSheet: { generatedAt: Date, body: String, pdfUrl: String },
  notes: String,
})
bookingSchema.index({ start: 1, end: 1 })
export const Booking = defineModel('Booking', bookingSchema)

export const Invoice = defineModel(
  'Invoice',
  new Schema({
    number: { type: String, required: true, unique: true },
    clientId: { type: ObjectId, ref: 'Client', required: true },
    clientProjectId: { type: ObjectId, ref: 'ClientProject' },
    items: [{ _id: false, description: String, qty: Number, unitPricePKR: Number, totalPKR: Number }],
    subtotalPKR: { type: Number, default: 0 },
    discountPKR: { type: Number, default: 0 },
    totalPKR: { type: Number, default: 0 },
    advancePercent: { type: Number, default: 50 },
    advancePaidPKR: { type: Number, default: 0 },
    status: oneOf(['draft', 'sent', 'partial', 'paid', 'void'], 'draft'),
    issuedAt: Date,
    dueAt: Date,
    paidAt: Date,
    paymentNote: String,
    pdfUrl: String,
  }),
)

/** Atomic sequence numbers, e.g. invoices per year. */
export const Counter = defineModel('Counter', new Schema({ key: { type: String, unique: true }, value: { type: Number, default: 0 } }))

export const Subscriber = defineModel(
  'Subscriber',
  new Schema({ email: { type: String, required: true, unique: true, lowercase: true, trim: true } }),
)

export const Moodboard = defineModel(
  'Moodboard',
  new Schema({ slug: { type: String, unique: true }, projectIds: [{ type: ObjectId, ref: 'Project' }], note: String }),
)
