import { Schema } from 'mongoose'
import { defineModel, ObjectId, oneOf } from './base.js'

const sessionSchema = new Schema(
  {
    id: { type: String, required: true },
    tokenHash: { type: String, required: true },
    previousTokenHash: String,
    rotatedAt: Date,
    ip: String,
    userAgent: String,
    createdAt: { type: Date, default: Date.now },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { _id: false },
)

export const User = defineModel(
  'User',
  new Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: oneOf(['owner', 'editor'], 'editor'),
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecret: { type: String, select: false },
    /** Last accepted code, so one code cannot be used twice. */
    twoFactorStep: { type: Number, select: false },
    lastLoginAt: Date,
    sessions: { type: [sessionSchema], default: [], select: false },
    isActive: { type: Boolean, default: true },
  }),
)

export const Client = defineModel(
  'Client',
  new Schema({
    name: { type: String, required: true },
    company: String,
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: String,
    whatsapp: String,
    /** Internal. Never sent to the portal. */
    notes: String,
    tags: [String],
    portalEnabled: { type: Boolean, default: false },
    lastSeenAt: Date,
    totalBilled: { type: Number, default: 0 },
    source: oneOf(['lead', 'referral', 'manual'], 'manual'),
    /** Raising this signs the client out everywhere. */
    sessionVersion: { type: Number, default: 0 },
    /** When Sadiq last sent this client a check-in, so the revive list does not nag. */
    lastOutreachAt: Date,
  }),
)

const magicToken = new Schema({
  tokenHash: { type: String, required: true, unique: true },
  purpose: oneOf(['login', 'download'], 'login'),
  clientId: { type: ObjectId, ref: 'Client' },
  deliverableId: { type: ObjectId, ref: 'Deliverable' },
  expiresAt: { type: Date, required: true, expires: 0 },
  usedAt: Date,
  ip: String,
})
export const MagicToken = defineModel('MagicToken', magicToken)

/** Check-in notes for quiet clients. Drafts only: nothing leaves until an admin sends it. */
export const OutreachDraft = defineModel('OutreachDraft', new Schema({
  clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
  subject: String,
  body: String,
  reason: String,
  status: oneOf(['draft', 'sent', 'dismissed'], 'draft'),
  sentAt: Date,
}))
