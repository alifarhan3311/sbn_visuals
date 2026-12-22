import { Router } from 'express'
import { requireAdmin } from '../../middleware/auth.js'
import { assistRouter } from './assist.js'
import { contentRouter } from './content.js'
import { deliveryRouter } from './delivery.js'
import { opsRouter } from './ops.js'
import { salesRouter } from './sales.js'

export const adminRouter = Router()
adminRouter.use(requireAdmin, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
// First, because /leads/:id and friends would otherwise swallow these paths.
adminRouter.use(assistRouter, contentRouter, salesRouter, deliveryRouter, opsRouter)
