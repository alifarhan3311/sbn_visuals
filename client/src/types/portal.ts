import type { ReviewComment, Stage } from './admin'
import type { Media } from './api'

export interface PortalMe { name: string; company?: string; email: string; studio: { name: string; whatsapp: string; phone: string; email: string } }
export interface Gate { allowed: boolean; reason?: string }
export interface ProjectCard { _id: string; title: string; description?: string; stage: Stage; stageHistory: { stage: Stage; enteredAt: string }[]; expectedDeliveryAt?: string; revisionsIncluded: number; revisionsUsed: number; status: string; toReview?: number }
export interface VersionCard { _id: string; version: number; label: string; status: 'in-review' | 'changes-requested' | 'approved'; posterUrl?: string; notesFromTeam?: string; changeSummary?: string; approvedAt?: string; createdAt: string; subtitles: ('en' | 'ur')[]; burnedIn: ('en' | 'ur')[]; download: Gate }
export interface PortalProject extends ProjectCard {
  contract: { terms: string; acceptedAt?: string; acceptedByEmail?: string } | null
  deliverables: VersionCard[]; assets: { _id: string; name?: string; bytes?: number; url?: string }[]
  bookings: { _id: string; title: string; start: string; end: string; allDay: boolean; location?: string; crew: string[]; status: 'tentative' | 'confirmed' | 'completed'; callSheet?: string }[]
  upsells: { name: string; reason?: string; pricePKR?: number; requestedAt?: string }[]
}
export interface ReviewVersion extends VersionCard { media: Media | null; versions: { _id: string; version: number; label: string; status: string }[]; comments: ReviewComment[]; project: { _id: string; title: string; revisionsIncluded: number; revisionsUsed: number } }
export interface PortalInvoice { _id: string; number: string; items: { description: string; qty: number; unitPricePKR: number; totalPKR: number }[]; subtotalPKR: number; discountPKR: number; totalPKR: number; advancePercent: number; advancePaidPKR: number; status: 'sent' | 'partial' | 'paid'; issuedAt?: string; dueAt?: string; paidAt?: string; paymentNote?: string }
