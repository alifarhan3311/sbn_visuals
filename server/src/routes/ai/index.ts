import { Router } from 'express'
import { z } from 'zod'
import { limit } from '../../middleware/rateLimit.js'
import { activePackages, packageNudge, recommendAddOns } from '../../services/quote/index.js'
import { ok, wrap } from '../../utils/http.js'
import { text } from '../../utils/schemas.js'

export const aiRouter = Router()

const scopeSchema = z.object({
  serviceSlug: text(120).optional(), packageTier: z.number().int().min(1).max(3).optional(), locationCount: z.number().int().min(1).max(50).default(1),
  deliverables: z.array(text(200)).max(12).default([]), text: text(2000).default(''),
})

/** Works with AI switched off: the choice and the prices are rules over the database. */
aiRouter.post('/addons', limit(1, 40), wrap(async (req, res) => {
  const scope = scopeSchema.parse(req.body)
  const packages = await activePackages()
  ok(res, { items: recommendAddOns(packages, scope), nudge: packageNudge(packages, scope) })
}))
