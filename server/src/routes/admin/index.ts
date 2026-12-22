import { Router } from 'express'
import { requireAdmin } from '../../middleware/auth.js'
import { contentRouter } from './content.js'
import { deliveryRouter } from './delivery.js'
import { opsRouter } from './ops.js'
import { salesRouter } from './sales.js'

export const adminRouter = Router()
adminRouter.use(requireAdmin, (_req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
adminRouter.use(contentRouter, salesRouter, deliveryRouter, opsRouter)
