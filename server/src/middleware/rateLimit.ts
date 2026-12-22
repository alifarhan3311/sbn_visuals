import { rateLimit } from 'express-rate-limit'
import { AppError } from '../utils/http.js'

/** Per-IP limit. Each call creates its own counter. */
export const limit = (windowMinutes: number, max: number, message = 'Too many requests, try again in a few minutes') =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => process.env.RATE_LIMIT_OFF === 'true' && process.env.NODE_ENV !== 'production',
    handler: (_req, _res, next) => next(new AppError(429, 'RATE_LIMITED', message)),
  })
