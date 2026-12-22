import type { AddOn, Brief, Media, Package, Project } from './api'

export interface Page<T> { items: T[]; total: number; page: number; pages: number }
export type LeadStatus = 'new' | 'contacted' | 'quoted' | 'won' | 'lost'
export type Stage = 'pre-pro' | 'shoot' | 'edit' | 'grade' | 'deliver' | 'complete'
export const STAGES: [Stage, string][] = [['pre-pro', 'Pre-pro'], ['shoot', 'Shoot'], ['edit', 'Edit'], ['grade', 'Grade'], ['deliver', 'Deliver'], ['complete', 'Complete']]

export interface AdminUser { id: string; name: string; email: string; role: 'owner' | 'editor'; sessionId: string }
export interface Lead {
  _id: string; name: string; email: string; phone?: string; company?: string; projectName?: string; serviceSlug?: string; packageTier?: number; budgetRange: string; shootDate?: string
  locationCount: number; message?: string; brief?: Brief & { model?: string }; score: number; scoreFactors: string[]; status: LeadStatus; lostReason?: string
  estimate?: { minPKR?: number; maxPKR?: number; confidence?: string; rationale?: string; approvedByAdmin: boolean }; recommendedAddOns: AddOn[]
  source?: { utmSource?: string; utmMedium?: string; utmCampaign?: string; referrer?: string; landingPath?: string; intent?: string }
  notes: { _id: string; body: string; authorName?: string; createdAt: string }[]; convertedProjectId?: string; followUpAt?: string; createdAt: string
}
export interface Client { _id: string; name: string; company?: string; email: string; phone?: string; whatsapp?: string; notes?: string; tags: string[]; portalEnabled: boolean; lastSeenAt?: string; totalBilled: number; source: string }
export interface Booking { _id: string; title: string; clientId?: { _id: string; name: string } | null; clientProjectId?: string; start: string; end: string; allDay: boolean; location?: string; crew: string[]; gear: string[]; status: 'tentative' | 'confirmed' | 'completed' | 'cancelled'; notes?: string; callSheet?: { body?: string; generatedAt?: string } }
export interface Reply { _id: string; authorType: 'client' | 'team'; authorName: string; body: string; createdAt: string }
export interface Annotation { type: 'rect' | 'arrow' | 'freehand'; points: [number, number][]; color: string }
export interface ReviewComment {
  _id: string; authorType: 'client' | 'team'; authorName: string; timecodeSeconds: number; timecodeDisplay: string; body: string; annotation?: Annotation; status: 'open' | 'resolved'; replies: Reply[]
  taskGroup?: string; priority?: string; createdAt: string; deliverable?: { _id: string; label: string; clientProjectId?: { _id: string; title: string } }
}
export interface Deliverable {
  _id: string; version: number; label: string; media: Media | null; notesFromTeam?: string; changeSummary?: { text?: string }; status: 'in-review' | 'changes-requested' | 'approved'; approvedAt?: string; approvedByEmail?: string
  downloadEnabled: boolean; subtitles: { lang: 'en' | 'ur'; srt?: string }[]; cutdowns?: { label: string; startSeconds: number; endSeconds: number; reason: string }[]; comments: { open: number; total: number }; createdAt: string
}
export interface Message { _id: string; authorType: 'client' | 'team'; authorName: string; body: string; createdAt: string }
export interface ClientProject {
  _id: string; clientId: { _id: string; name: string; company?: string; email: string; portalEnabled?: boolean; lastSeenAt?: string }; title: string; description?: string; stage: Stage; stageHistory: { stage: Stage; enteredAt: string; by?: string }[]
  expectedDeliveryAt?: string; packageTier?: number; revisionsIncluded: number; revisionsUsed: number; downloadBeforePayment: boolean; contract?: { terms?: string; acceptedAt?: string; acceptedByEmail?: string }
  assets: (Media & { originalName?: string })[]; statusSummary?: { text?: string }; upsells: { name: string; requestedAt?: string }[]; isArchived: boolean; createdAt: string
}
export interface Invoice {
  _id: string; number: string; clientId: { _id: string; name: string; company?: string }; clientProjectId?: { _id: string; title: string }; items: { description: string; qty: number; unitPricePKR: number; totalPKR: number }[]
  subtotalPKR: number; discountPKR: number; totalPKR: number; advancePercent: number; advancePaidPKR: number; status: 'draft' | 'sent' | 'partial' | 'paid' | 'void'; issuedAt?: string; dueAt?: string; paymentNote?: string; createdAt: string
}
export type AdminProject = Project & { status: 'draft' | 'published' | 'archived'; stats: { views: number; opens: number } }
export type AdminPackage = Package & { isActive: boolean }
