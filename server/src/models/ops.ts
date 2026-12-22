import { Schema } from 'mongoose'
import { defineModel, ObjectId } from './base.js'

export const EVENT_NAMES = [
  'page_view', 'reel_play', 'work_open', 'whatsapp_click', 'deck_download', 'form_submit', 'brief_started',
  'brief_completed', 'ai_search', 'addon_viewed', 'addon_accepted',
] as const

const EIGHTEEN_MONTHS = 60 * 60 * 24 * 548

const eventSchema = new Schema({
  name: { type: String, enum: EVENT_NAMES as unknown as string[], required: true },
  path: String,
  projectId: { type: ObjectId, ref: 'Project' },
  serviceSlug: String,
  sessionId: String,
  meta: Schema.Types.Mixed,
  ip: String,
  userAgent: String,
  createdAt: { type: Date, default: Date.now, expires: EIGHTEEN_MONTHS },
})
eventSchema.index({ name: 1, createdAt: -1 })
eventSchema.index({ sessionId: 1 })
export const Event = defineModel('Event', eventSchema)

const auditSchema = new Schema({
  actor: { type: ObjectId, ref: 'User' },
  actorName: String,
  action: String,
  model: String,
  docId: String,
  before: Schema.Types.Mixed,
  after: Schema.Types.Mixed,
  ip: String,
}, { suppressReservedKeysWarning: true })
auditSchema.index({ createdAt: -1 })
export const AuditLog = defineModel('AuditLog', auditSchema)

const usageSchema = new Schema({
  feature: String, model: String, promptTokens: Number, completionTokens: Number, costUsd: Number,
  latencyMs: Number, ok: Boolean, errorCode: String, sessionId: String,
}, { suppressReservedKeysWarning: true })
usageSchema.index({ createdAt: -1 })
export const AiUsage = defineModel('AiUsage', usageSchema)

export const AiCache = defineModel('AiCache', new Schema({
  key: { type: String, unique: true },
  value: Schema.Types.Mixed,
  expiresAt: { type: Date, expires: 0 },
}))

/** Every email the system tried to send. Without a provider this is where they end up. */
export const MailLog = defineModel('MailLog', new Schema({
  to: String, subject: String, template: String,
  status: { type: String, enum: ['sent', 'failed', 'logged'] },
  error: String,
  /** Only kept when no provider is configured, because it can contain a sign-in link. */
  html: String,
}))
