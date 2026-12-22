import cookieParser from 'cookie-parser'
import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { env } from './config/env.js'
import { sameOriginWrites } from './middleware/auth.js'
import { errorHandler, notFoundHandler } from './middleware/error.js'
import { adminRouter } from './routes/admin/index.js'
import { aiRouter } from './routes/ai/index.js'
import { authRouter } from './routes/auth.js'
import { clientRouter } from './routes/client/index.js'
import { filesRouter } from './routes/files.js'
import { healthRouter } from './routes/health.js'
import { publicRouter } from './routes/public/index.js'
import { seoRouter } from './routes/seo.js'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  // One proxy (Railway, Render, nginx) sits in front in production; rate limits need the real client IP.
  if (env.isProduction) app.set('trust proxy', 1)
  // The site may live on another subdomain; CORS decides who can read, so this header must not block it first.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }))
  app.use(cors({ origin: env.CLIENT_URL, credentials: true }))
  app.use(express.json({ limit: '1mb' }))
  app.use('/api/public/events', express.text({ limit: '8kb' }))

  app.use(cookieParser())
  app.use(sameOriginWrites)

  app.use('/api/health', healthRouter)
  app.use('/api/files', filesRouter)
  app.use('/api/public', publicRouter)
  app.use('/api/ai', aiRouter)
  app.use('/api/auth', authRouter)
  app.use('/api/admin', adminRouter)
  app.use('/api/client', clientRouter)
  app.use('/api', seoRouter)

  app.use(notFoundHandler)
  app.use(errorHandler)
  return app
}
