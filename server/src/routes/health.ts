import { Router } from 'express'
import { dbStatus } from '../config/db.js'

export const healthRouter = Router()

/** 503 when a configured database is down, so an uptime ping notices. */
healthRouter.get('/', (_req, res) => {
  const db = dbStatus()
  const healthy = db === 'connected' || db === 'not-configured'
  const data = { status: healthy ? 'ok' : 'degraded', db, uptimeSeconds: Math.round(process.uptime()) }
  if (healthy) return void res.json({ ok: true, data })
  res.status(503).json({ ok: false, error: { code: 'DB_UNAVAILABLE', message: 'Database unavailable', details: data } })
})
