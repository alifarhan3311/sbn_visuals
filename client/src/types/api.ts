/** Mirrors the server models. A mismatch here is a bug. */
export type AspectRatio = '16:9' | '9:16' | '1:1'
export type ProjectType = 'wedding' | 'corporate' | 'brand-film' | 'product' | 'event' | 'photography' | 'motion' | 'vertical' | 'podcast'

export interface Media {
  _id: string
  url?: string
  posterUrl?: string
  resourceType: 'image' | 'video' | 'raw'
  format?: string
  width?: number
  height?: number
  duration?: number
  alt?: string
  caption?: string
  variants: { label: '4k' | '1080' | '720' | 'vertical' | 'webm'; url: string; bytes?: number }[]
}

export interface Project {
  _id: string
  title: string
  slug: string
  clientName?: string
  summary?: string
  brief?: string
  role: string[]
  credits: { name: string; role: string }[]
  type: ProjectType
  categories: string[]
  tags: string[]
  year?: number
  durationSeconds?: number
  aspectRatios: AspectRatio[]
  cover?: Media
  reel?: Media
  stills: Media[]
  grade?: { before?: Media; after?: Media }
  featured: boolean
  isPlaceholder?: boolean
  seo?: { title?: string; description?: string; ogImage?: Media }
  createdAt: string
}

export interface Service {
  _id: string
  name: string
  slug: string
  blurb?: string
  deliverables: string[]
  turnaround?: string
  params: { label: string; value: number }[]
}

export interface AddOn { name: string; pricePKR: number; description?: string; reason?: string }

export interface Package {
  _id: string
  name: string
  tier: 1 | 2 | 3
  startingPricePKR: number
  includes: string[]
  excludes: string[]
  revisionsIncluded: number
  deliveryDays: number
  locationsIncluded: number
  addOns: AddOn[]
  isPlaceholderPricing: boolean
}

export interface Gear { _id: string; category: string; name: string; note?: string }
export interface Faq { _id: string; question: string; answer: string }
export interface Testimonial { _id: string; clientName: string; company?: string; body: string; rating?: number }
export interface ClientLogo { _id: string; name: string; logo?: Media; url?: string }

export interface SiteSettings {
  brandName: string
  ownerName: string
  ownerTitle?: string
  tagline?: string
  phone: string
  whatsapp: string
  email: string
  address: string
  mapsUrl: string
  geo?: { lat?: number; lng?: number }
  socials: { platform: string; url: string }[]
  showreel?: Media
  showreelVertical?: Media
  heroImages?: Media[]
  galleryWedding?: Media[]
  galleryCorporate?: Media[]
  portrait?: Media
  deckPdfUrl?: string
  sectionOrder: string[]
  sectionVisibility: Record<string, boolean>
  announcement?: { text?: string; isActive: boolean; href?: string }
  seo?: { title?: string; description?: string; ogImage?: Media }
  maintenanceMode: boolean
  aiEnabled: boolean
}

export interface Brief {
  objective: string
  audience: string
  deliverables: string[]
  formats: string[]
  shotTypes: string[]
  references: string[]
  timeline: string
  rawInput: string
}
