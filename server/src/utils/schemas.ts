import { isValidObjectId } from 'mongoose'
import { z } from 'zod'

export const id = z.string().refine((v) => /^[a-f\d]{24}$/i.test(v) && isValidObjectId(v), 'Invalid id')
export const optionalId = z.union([id, z.literal('').transform(() => null), z.null()]).optional()
export const text = (max: number) => z.string().trim().max(max)
export const required = (max: number, label = 'This field') => z.string().trim().min(1, `${label} is required`).max(max)
export const email = z.email('Enter a valid email address').trim().max(200)
export const optionalDate = z.union([z.coerce.date(), z.literal('').transform(() => null), z.null()]).optional()
export const slug = z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and hyphens').max(120)
/** Only http(s), mailto, tel or site-relative links. Blocks javascript: URLs. */
export const link = z.string().trim().max(500).refine((v) => v === '' || /^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(v), 'Enter a full link starting with https://')

export const slugify = (value: string) =>
  value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'untitled'
