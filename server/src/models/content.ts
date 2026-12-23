import { Schema } from 'mongoose'
import { defineModel, ObjectId, oneOf } from './base.js'

export const PROJECT_TYPES = ['wedding', 'corporate', 'brand-film', 'product', 'event', 'photography', 'motion', 'vertical', 'podcast'] as const
export const RATIOS = ['16:9', '9:16', '1:1'] as const

export const Media = defineModel(
  'Media',
  new Schema({
    publicId: { type: String, required: true, unique: true },
    /** 'private' files are only ever served through signed links. */
    access: oneOf(['public', 'private'], 'public'),
    provider: oneOf(['cloudinary', 'local', 'static'], 'cloudinary'),
    url: String,
    secureUrl: String,
    resourceType: oneOf(['image', 'video', 'raw'], 'image'),
    format: String,
    width: Number,
    height: Number,
    duration: Number,
    bytes: Number,
    variants: [{ _id: false, label: oneOf(['4k', '1080', '720', 'vertical', 'webm']), url: String, bytes: Number }],
    posterUrl: String,
    alt: String,
    caption: String,
    originalName: String,
    aiGenerated: { alt: String, tags: { type: [String], default: undefined } },
    uploadedBy: { type: ObjectId, ref: 'User' },
  }),
)

const mediaRef = { type: ObjectId, ref: 'Media' }

const projectSchema = new Schema({
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  clientName: String,
  clientId: { type: ObjectId, ref: 'Client' },
  summary: String,
  brief: String,
  role: [String],
  credits: [{ _id: false, name: String, role: String }],
  type: oneOf(PROJECT_TYPES, 'brand-film'),
  categories: [String],
  tags: [String],
  year: Number,
  durationSeconds: Number,
  aspectRatios: [oneOf(RATIOS)],
  cover: mediaRef,
  reel: mediaRef,
  stills: [mediaRef],
  grade: { before: mediaRef, after: mediaRef },
  featured: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  status: oneOf(['draft', 'published', 'archived'], 'draft'),
  /** Demo content from the seed. Shown with a label so it can never pass for real work. */
  isPlaceholder: { type: Boolean, default: false },
  seo: { title: String, description: String, ogImage: mediaRef },
  embedding: { type: [Number], select: false, default: undefined },
  embeddingText: { type: String, select: false },
  stats: { views: { type: Number, default: 0 }, opens: { type: Number, default: 0 } },
})
projectSchema.index({ status: 1, featured: 1, order: 1 })
projectSchema.index({ title: 'text', summary: 'text', tags: 'text' })
export const Project = defineModel('Project', projectSchema)

const embedded = {
  embedding: { type: [Number], select: false, default: undefined },
  embeddingText: { type: String, select: false },
}
const ordered = { order: { type: Number, default: 0 }, isActive: { type: Boolean, default: true } }

export const Service = defineModel(
  'Service',
  new Schema({
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    blurb: String,
    deliverables: [String],
    turnaround: String,
    params: [{ _id: false, label: String, value: Number }],
    icon: String,
    /** How profitable this work is, used only for lead scoring. */
    margin: oneOf(['low', 'normal', 'high'], 'normal'),
    ...ordered,
    ...embedded,
  }),
)

export const Package = defineModel(
  'Package',
  new Schema({
    name: { type: String, required: true },
    tier: { type: Number, enum: [1, 2, 3], required: true },
    startingPricePKR: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'PKR' },
    includes: [String],
    excludes: [String],
    revisionsIncluded: { type: Number, default: 2 },
    deliveryDays: { type: Number, default: 14 },
    locationsIncluded: { type: Number, default: 1 },
    addOns: [{ _id: false, name: String, pricePKR: Number, description: String, serviceSlugs: [String] }],
    isPlaceholderPricing: { type: Boolean, default: true },
    ...ordered,
  }),
)

export const Gear = defineModel(
  'Gear',
  new Schema({
    category: oneOf(['camera', 'lens', 'light', 'audio', 'grade', 'other'], 'other'),
    name: { type: String, required: true },
    note: String,
    ...ordered,
  }),
)

export const Faq = defineModel(
  'Faq',
  new Schema({ question: { type: String, required: true }, answer: { type: String, required: true }, ...ordered, ...embedded }),
)

export const Testimonial = defineModel(
  'Testimonial',
  new Schema({
    clientName: { type: String, required: true },
    company: String,
    body: { type: String, required: true },
    rating: { type: Number, min: 1, max: 5 },
    projectId: { type: ObjectId, ref: 'Project' },
    isApproved: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  }),
)

export const ClientLogo = defineModel(
  'ClientLogo',
  new Schema({ name: { type: String, required: true }, logo: mediaRef, url: String, ...ordered }),
)

export const SECTIONS = ['hero', 'work', 'gallery', 'services', 'process', 'studio', 'export'] as const

export const Settings = defineModel(
  'Settings',
  new Schema({
    key: { type: String, default: 'main', unique: true },
    brandName: String,
    ownerName: String,
    ownerTitle: String,
    tagline: String,
    phone: String,
    whatsapp: String,
    email: String,
    address: String,
    mapsUrl: String,
    geo: { lat: Number, lng: Number },
    socials: [{ _id: false, platform: String, url: String }],
    showreel: mediaRef,
    showreelVertical: mediaRef,
    /** Pictures behind the headline. With none, the showreel plays there. */
    heroImages: [mediaRef],
    galleryWedding: [mediaRef],
    galleryCorporate: [mediaRef],
    portrait: mediaRef,
    deckPdfUrl: String,
    sectionOrder: { type: [String], default: () => [...SECTIONS] },
    sectionVisibility: { type: Map, of: Boolean, default: {} },
    announcement: { text: String, isActive: { type: Boolean, default: false }, href: String },
    seo: { title: String, description: String, ogImage: mediaRef },
    maintenanceMode: { type: Boolean, default: false },
    /** Bank, Easypaisa or JazzCash details printed on invoices. */
    paymentNote: String,
    /** Past replies the AI copies the owner's tone from. */
    replySamples: [String],
    ai: {
      enabled: { type: Boolean, default: true },
      dailyTokenBudget: { type: Number, default: 2_000_000 },
      tokensUsedToday: { type: Number, default: 0 },
      resetAt: Date,
    },
  }),
)

/** Every place on the settings document that holds a file. */
export const SETTINGS_MEDIA = ['showreel', 'showreelVertical', 'heroImages', 'galleryWedding', 'galleryCorporate', 'portrait', 'seo.ogImage']

export async function getSettings() {
  const settings =
    (await Settings.findOne({ key: 'main' })) ??
    (await Settings.findOneAndUpdate({ key: 'main' }, { $setOnInsert: { key: 'main' } }, { upsert: true, returnDocument: 'after' }))!
  // A section added in a later version joins an order saved before it, after the one it follows by default.
  const order = [...settings.sectionOrder]
  for (const [i, section] of SECTIONS.entries()) if (!order.includes(section)) order.splice(order.indexOf(SECTIONS[i - 1]!) + 1, 0, section)
  if (order.length !== settings.sectionOrder.length) settings.sectionOrder = order
  return settings
}
