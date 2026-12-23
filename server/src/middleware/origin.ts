import type { RequestHandler } from 'express'
import { env } from '../config/env.js'
import { safeEqual } from '../utils/crypto.js'
import { AppError } from '../utils/http.js'

/**
 * When the site's host passes requests on, it adds a shared secret. Requests without it are refused:
 * they came straight to this server, where the visitor's address could be made up to dodge rate limits.
 */
export const throughSite: RequestHandler = (req, _res, next) => {
  if (!env.ORIGIN_SECRET || req.path === '/api/health') return next()
  if (!safeEqual(req.get('x-origin-secret') ?? '', env.ORIGIN_SECRET)) return next(new AppError(403, 'DIRECT_ACCESS', 'Open the website instead'))
  // Every proxy on the way adds itself to x-forwarded-for. Vercel's own header names the visitor alone.
  const visitor = req.get('x-vercel-forwarded-for')?.split(',')[0]?.trim()
  if (visitor) req.headers['x-forwarded-for'] = visitor
  next()
}
