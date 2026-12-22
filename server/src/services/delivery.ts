import { env } from '../config/env.js'
import { Client, ClientProject, Deliverable, Invoice, Media, Package, type Ref, type STAGES } from '../models/index.js'
import { formatDay } from '../utils/dates.js'
import { downloadUrl, playbackUrl } from './media/index.js'
import { sendMail } from './mail/index.js'

export const STAGE_LABEL: Record<(typeof STAGES)[number], string> = {
  'pre-pro': 'Pre-production', shoot: 'Shoot', edit: 'Edit', grade: 'Grade', deliver: 'Delivery', complete: 'Complete',
}

export const portalLink = (path = '') => `${env.CLIENT_URL[0]}/portal${path}`

/** Emails the client about a project, but only once their portal access is switched on. */
export async function notifyClient(clientProjectId: Ref, mail: { template: string; subject: string; heading: string; body: string[]; label?: string; path?: string }) {
  const project = await ClientProject.findOne({ _id: clientProjectId }).lean()
  const client = project && (await Client.findOne({ _id: project.clientId, portalEnabled: true }).lean())
  if (!client) return
  const { label = 'Open the project', path = `/projects/${project._id}`, ...rest } = mail
  await sendMail({ to: client.email, ...rest, action: { label, url: portalLink(path) } })
}

/** Plain sentence from stage and date. The AI layer can rewrite it; an admin can edit it. */
export function defaultStatus(project: { stage?: string | null; expectedDeliveryAt?: Date | null }): string {
  const stage = project.stage ?? 'pre-pro'
  const due = project.expectedDeliveryAt ? ` Delivery is planned for ${formatDay(project.expectedDeliveryAt)}.` : ''
  const lines: Record<string, string> = {
    'pre-pro': 'We are planning the shoot.', shoot: 'We are shooting.', edit: 'Your edit is in progress.', grade: 'Your film is being graded.', deliver: 'Final files are being prepared.',
  }
  return stage === 'complete' ? 'This project is complete.' : `${lines[stage]}${due}`
}

interface Gate { allowed: boolean; reason?: string }

/** Final files unlock when the cut is approved, downloads are on, and (unless waived) invoices are paid. */
export async function downloadGate(
  deliverable: { status?: string | null; downloadEnabled?: boolean | null }, project: { _id: Ref; downloadBeforePayment?: boolean | null },
): Promise<Gate> {
  if (deliverable.status !== 'approved') return { allowed: false, reason: 'Approve this version to unlock the download' }
  if (!deliverable.downloadEnabled) return { allowed: false, reason: 'Final files are being prepared' }
  if (!project.downloadBeforePayment && (await Invoice.exists({ clientProjectId: project._id, status: { $in: ['sent', 'partial'] } }))) {
    return { allowed: false, reason: 'Downloads unlock once the invoice is paid' }
  }
  return { allowed: true }
}

export async function withPlayback<T extends { media?: Ref }>(deliverable: T) {
  const media = deliverable.media ? await Media.findOne({ _id: deliverable.media }).lean() : null
  return {
    ...deliverable,
    media: media && { _id: media._id, resourceType: media.resourceType, width: media.width, height: media.height, duration: media.duration, posterUrl: media.posterUrl, url: playbackUrl(media) },
  }
}

export async function finalFileUrl(deliverableId: Ref, variant?: string) {
  const deliverable = await Deliverable.findOne({ _id: deliverableId }).lean()
  const media = deliverable?.media && (await Media.findOne({ _id: deliverable.media }).lean())
  return media ? downloadUrl(media, variant) : undefined
}

/** Follow-on work offered when a project completes: real add-ons from the price list. */
export async function completionUpsells() {
  const packages = await Package.find({ isActive: true }).lean()
  const seen = new Map(packages.flatMap((p) => p.addOns).map((a) => [a.name, a]))
  return [...seen.values()].filter((a) => a.name && !/rush/i.test(a.name)).slice(0, 3).map((a) => ({ name: a.name, reason: a.description, pricePKR: a.pricePKR }))
}
