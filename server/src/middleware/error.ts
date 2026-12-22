import type { ErrorRequestHandler, RequestHandler } from 'express'
import mongoose from 'mongoose'
import { ZodError } from 'zod'
import { reportError } from '../config/monitoring.js'
import { env } from '../config/env.js'
import { AppError } from '../utils/http.js'

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`))
}

function normalize(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof ZodError) {
    const details = error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))
    return new AppError(400, 'VALIDATION', details[0]?.message ?? 'Invalid input', details)
  }
  if (error instanceof mongoose.Error.CastError) return new AppError(400, 'BAD_REQUEST', `Invalid ${error.path}`)
  if (error instanceof mongoose.Error.ValidationError) return new AppError(400, 'VALIDATION', error.message)
  if (error && typeof error === 'object') {
    const e = error as { code?: unknown; keyValue?: object; status?: unknown; expose?: unknown; message?: string; name?: string }
    if (e.code === 11000) {
      return new AppError(409, 'DUPLICATE', `Already in use: ${Object.keys(e.keyValue ?? {}).join(', ')}`)
    }
    // body-parser and friends: malformed JSON, payload too large
    if (typeof e.status === 'number' && e.status < 500 && e.expose) {
      return new AppError(e.status, 'BAD_REQUEST', e.message ?? 'Bad request')
    }
    if (e.status === 404) return new AppError(404, 'NOT_FOUND', 'Not found')
    if (e.name === 'MongooseError' || e.name === 'MongoNotConnectedError' || e.name === 'MongoServerSelectionError') {
      return new AppError(503, 'DB_UNAVAILABLE', 'The database is unavailable, try again shortly')
    }
  }
  return new AppError(500, 'INTERNAL', 'Something went wrong')
}

export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) return next(error)
  const appError = normalize(error)
  if (appError.status >= 500) {
    console.error(`[error] ${req.method} ${req.path}`, error)
    reportError(error)
  }
  const message = appError.code === 'INTERNAL' && !env.isProduction ? String((error as Error)?.message ?? error) : appError.message
  res.status(appError.status).json({
    ok: false,
    error: { code: appError.code, message, ...(appError.details ? { details: appError.details } : {}) },
  })
}
