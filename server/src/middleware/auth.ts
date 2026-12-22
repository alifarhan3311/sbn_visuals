import type { CookieOptions, Request, RequestHandler, Response } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { Client, User } from '../models/index.js'
import { AppError, wrap } from '../utils/http.js'

export interface AdminActor { id: string; name: string; email: string; role: 'owner' | 'editor'; sessionId: string; twoFactorEnabled: boolean }
export interface ClientActor { id: string; name: string; email: string }
declare module 'express-serve-static-core' {
  interface Request { admin?: AdminActor; client?: ClientActor }
}

const ACCESS_MINUTES = 15
const DAY = 24 * 60 * 60 * 1000
export const REFRESH_MS = 30 * DAY
const CLIENT_MS = 30 * DAY

/** Lax plus the origin check below is the CSRF defence, so the API must share a site with the front end. */
const cookie = (path: string, maxAge: number): CookieOptions => ({
  httpOnly: true, secure: env.isProduction, sameSite: 'lax', path, maxAge,
  ...(env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== 'localhost' ? { domain: env.COOKIE_DOMAIN } : {}),
})
const clear = (res: Response, name: string, path: string) => {
  const { maxAge: _maxAge, ...options } = cookie(path, 0)
  res.clearCookie(name, options)
}

export function setAdminCookies(res: Response, user: { id: string; sessionId: string }, refreshToken?: string) {
  const access = jwt.sign({ sid: user.sessionId }, env.JWT_ACCESS_SECRET, { subject: user.id, audience: 'admin', expiresIn: ACCESS_MINUTES * 60 })
  res.cookie('sbn_access', access, cookie('/api', ACCESS_MINUTES * 60_000))
  if (refreshToken) res.cookie('sbn_refresh', refreshToken, cookie('/api/auth', REFRESH_MS))
}
export function clearAdminCookies(res: Response) {
  clear(res, 'sbn_access', '/api')
  clear(res, 'sbn_refresh', '/api/auth')
}

export function setClientCookie(res: Response, client: { id: string; sessionVersion: number }) {
  const token = jwt.sign({ v: client.sessionVersion }, env.JWT_REFRESH_SECRET, { subject: client.id, audience: 'client', expiresIn: CLIENT_MS / 1000 })
  res.cookie('sbn_client', token, cookie('/api', CLIENT_MS))
}
export const clearClientCookie = (res: Response) => clear(res, 'sbn_client', '/api')

const unauthorized = (message = 'Sign in to continue') => new AppError(401, 'UNAUTHORIZED', message)

function verify(token: unknown, secret: string, audience: string): jwt.JwtPayload | null {
  if (typeof token !== 'string') return null
  try {
    return jwt.verify(token, secret, { audience, algorithms: ['HS256'] }) as jwt.JwtPayload
  } catch {
    return null
  }
}

export async function readAdmin(req: Request): Promise<AdminActor | null> {
  const payload = verify(req.cookies?.sbn_access, env.JWT_ACCESS_SECRET, 'admin')
  if (!payload) return null
  // Checked against the database each time, so a forced logout or role change applies at once.
  const user = await User.findOne({ _id: payload.sub, isActive: true, 'sessions.id': payload.sid }).lean()
  return user ? { id: String(user._id), name: user.name, email: user.email, role: user.role as AdminActor['role'], sessionId: payload.sid, twoFactorEnabled: Boolean(user.twoFactorEnabled) } : null
}

export const requireAdmin: RequestHandler = wrap(async (req, _res, next) => {
  const admin = await readAdmin(req)
  if (!admin) throw unauthorized()
  req.admin = admin
  next()
})

export const requireOwner: RequestHandler = (req, _res, next) =>
  next(req.admin?.role === 'owner' ? undefined : new AppError(403, 'FORBIDDEN', 'Only the owner can do this'))

export async function readClient(req: Request, res: Response): Promise<ClientActor | null> {
  const payload = verify(req.cookies?.sbn_client, env.JWT_REFRESH_SECRET, 'client')
  if (!payload) return null
  const client = await Client.findOne({ _id: payload.sub, portalEnabled: true })
  if (!client || client.sessionVersion !== payload.v) return null
  // Sliding 30 days: renew at most once a day.
  if (Date.now() - payload.iat! * 1000 > DAY) setClientCookie(res, { id: String(client._id), sessionVersion: client.sessionVersion })
  if (!client.lastSeenAt || Date.now() - client.lastSeenAt.getTime() > 5 * 60_000) await Client.updateOne({ _id: client._id }, { lastSeenAt: new Date() })
  return { id: String(client._id), name: client.name, email: client.email }
}

export const requireClient: RequestHandler = wrap(async (req, res, next) => {
  const client = await readClient(req, res)
  if (!client) throw unauthorized('Your session has ended. Ask for a new sign-in link')
  req.client = client
  next()
})

/** Refuses state changes from pages on other origins. */
export const sameOriginWrites: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin')
  const safe = ['GET', 'HEAD', 'OPTIONS'].includes(req.method) || !origin || env.CLIENT_URL.includes(origin)
  next(safe ? undefined : new AppError(403, 'BAD_ORIGIN', 'Request blocked'))
}
