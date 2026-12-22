import { Schema } from 'mongoose'
import { defineModel, ObjectId, oneOf } from './base.js'

export const STAGES = ['pre-pro', 'shoot', 'edit', 'grade', 'deliver', 'complete'] as const
export const TASK_GROUPS = ['color', 'audio', 'cut', 'graphics', 'other'] as const

const mediaRef = { type: ObjectId, ref: 'Media' }

export const ClientProject = defineModel(
  'ClientProject',
  new Schema({
    clientId: { type: ObjectId, ref: 'Client', required: true, index: true },
    projectId: { type: ObjectId, ref: 'Project' },
    title: { type: String, required: true },
    description: String,
    stage: oneOf(STAGES, 'pre-pro'),
    stageHistory: [{ _id: false, stage: String, enteredAt: { type: Date, default: Date.now }, by: String }],
    expectedDeliveryAt: Date,
    packageTier: Number,
    revisionsIncluded: { type: Number, default: 2 },
    revisionsUsed: { type: Number, default: 0 },
    /** When false, final files stay locked until every invoice on the project is paid. */
    downloadBeforePayment: { type: Boolean, default: false },
    contract: { terms: String, acceptedAt: Date, acceptedByEmail: String, acceptedIp: String },
    assets: [mediaRef],
    statusSummary: { text: String, generatedAt: Date },
    /** Follow-on work offered in the portal once the project completes. */
    upsells: [{ _id: false, name: String, reason: String, pricePKR: Number, requestedAt: Date }],
    isArchived: { type: Boolean, default: false },
  }),
)

const deliverableSchema = new Schema({
  clientProjectId: { type: ObjectId, ref: 'ClientProject', required: true },
  version: { type: Number, required: true },
  label: String,
  media: mediaRef,
  posterUrl: String,
  durationSeconds: Number,
  notesFromTeam: String,
  changeSummary: { text: String, generatedAt: Date, model: String },
  status: oneOf(['in-review', 'changes-requested', 'approved'], 'in-review'),
  approvedAt: Date,
  approvedByEmail: String,
  downloadEnabled: { type: Boolean, default: false },
  subtitles: [{ _id: false, lang: oneOf(['en', 'ur']), srt: String, burnedInUrl: String }],
  cutdowns: [{ _id: false, label: String, startSeconds: Number, endSeconds: Number, reason: String }],
})
deliverableSchema.index({ clientProjectId: 1, version: -1 }, { unique: true })
export const Deliverable = defineModel('Deliverable', deliverableSchema)

const commentSchema = new Schema({
  deliverableId: { type: ObjectId, ref: 'Deliverable', required: true },
  authorType: oneOf(['client', 'team'], 'client'),
  authorName: String,
  authorEmail: String,
  timecodeSeconds: { type: Number, required: true },
  timecodeDisplay: String,
  body: { type: String, required: true },
  annotation: {
    type: new Schema({ type: oneOf(['rect', 'arrow', 'freehand']), points: [[Number]], color: String }, { _id: false }),
    default: undefined,
  },
  status: oneOf(['open', 'resolved'], 'open'),
  resolvedBy: String,
  resolvedAt: Date,
  replies: [{ authorType: String, authorName: String, body: String, createdAt: { type: Date, default: Date.now } }],
  taskGroup: oneOf(TASK_GROUPS),
  priority: oneOf(['high', 'medium', 'low']),
})
commentSchema.index({ deliverableId: 1, timecodeSeconds: 1 })
export const ReviewComment = defineModel('ReviewComment', commentSchema)

const messageSchema = new Schema({
  clientProjectId: { type: ObjectId, ref: 'ClientProject', required: true },
  authorType: oneOf(['client', 'team'], 'client'),
  authorName: String,
  body: { type: String, required: true },
  readAt: Date,
})
messageSchema.index({ clientProjectId: 1, createdAt: 1 })
export const Message = defineModel('Message', messageSchema)
