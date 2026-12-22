import type { Request } from 'express'
import { AuditLog } from '../models/index.js'

const HIDDEN = new Set(['passwordHash', 'twoFactorSecret', 'sessions', 'embedding', 'embeddingText', 'updatedAt'])

/** Keeps only the fields that changed, so the log stays readable. */
export function diff(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  const a: Record<string, unknown> = {}
  const b: Record<string, unknown> = {}
  for (const key of new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])) {
    if (HIDDEN.has(key) || JSON.stringify(before?.[key]) === JSON.stringify(after?.[key])) continue
    if (before) a[key] = before[key]
    if (after) b[key] = after[key]
  }
  return { before: before ? a : undefined, after: after ? b : undefined }
}

const plain = (doc: unknown): Record<string, unknown> | null => (doc ? JSON.parse(JSON.stringify(doc)) : null)

export async function audit(req: Request, action: string, model: string, docId: unknown, before?: unknown, after?: unknown) {
  await AuditLog.create({
    actor: req.admin?.id, actorName: req.admin?.name, action, model, docId: String(docId ?? ''), ...diff(plain(before), plain(after)), ip: req.ip,
  } as never)
}
