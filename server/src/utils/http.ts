import type { NextFunction, Request, RequestHandler, Response } from 'express'

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
  }
}

export const notFound = (what = 'Record') => new AppError(404, 'NOT_FOUND', `${what} not found`)
export const badRequest = (message: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', message, details)
export const conflict = (message: string, details?: unknown) => new AppError(409, 'CONFLICT', message, details)

/** Sends the success half of the `{ ok, data }` envelope. */
export const ok = (res: Response, data: unknown = null, status = 200) => res.status(status).json({ ok: true, data })

/** Express 4 does not catch rejected promises; this forwards them to the error middleware. */
export const wrap =
  (handler: (req: Request, res: Response, next: NextFunction) => unknown): RequestHandler =>
  (req, res, next) => {
    Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next)
  }
