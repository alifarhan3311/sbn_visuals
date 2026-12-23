import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import { z } from 'zod'
import { env } from '../config/env.js'
import {
  clearAdminCookies, clearClientCookie, readAdmin, readClient, REFRESH_MS, setAdminCookies, setClientCookie,
} from '../middleware/auth.js'
import { limit } from '../middleware/rateLimit.js'
import { Client, MagicToken, User } from '../models/index.js'
import { addDemoClient } from '../services/demoClient.js'
import { sendMail } from '../services/mail/index.js'
import { hashPassword, randomToken, safeEqual, sha256, verifyPassword } from '../utils/crypto.js'
import { AppError, ok, wrap } from '../utils/http.js'
import { email, required } from '../utils/schemas.js'
import { checkTotp } from '../utils/totp.js'

export const authRouter = Router()

const MAX_SESSIONS = 10
// Verified when the account does not exist, so response time gives nothing away.
const decoy = hashPassword(randomToken())

authRouter.post('/login', limit(15, 10, 'Too many sign-in attempts. Wait 15 minutes'), wrap(async (req, res) => {
  const input = z.object({ email, password: z.string().min(1).max(200), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code').optional() }).parse(req.body)
  const user = await User.findOne({ email: input.email.toLowerCase(), isActive: true }).select('+passwordHash +twoFactorSecret +twoFactorStep +sessions')
  const valid = await verifyPassword(input.password, user?.passwordHash ?? (await decoy))
  if (!user || !valid) throw new AppError(401, 'BAD_CREDENTIALS', 'Wrong email or password')
  if (user.twoFactorEnabled) {
    if (!input.code) return ok(res, { twoFactorRequired: true })
    const step = checkTotp(user.twoFactorSecret ?? '', input.code)
    if (step === null || step <= (user.twoFactorStep ?? 0)) throw new AppError(401, 'BAD_CODE', 'That code is not right. Try the next one')
    user.twoFactorStep = step
  }
  const refreshToken = randomToken()
  const session = { id: randomUUID(), tokenHash: sha256(refreshToken), ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300), createdAt: new Date(), lastSeenAt: new Date() }
  const alive = user.sessions.filter((s) => Date.now() - s.lastSeenAt.getTime() < REFRESH_MS).slice(-(MAX_SESSIONS - 1))
  user.set('sessions', [...alive, session])
  user.lastLoginAt = new Date()
  await user.save()
  setAdminCookies(res, { id: String(user._id), sessionId: session.id }, refreshToken)
  ok(res, { user: { id: user._id, name: user.name, email: user.email, role: user.role } })
}))

const setupOpen = async () => Boolean(env.SETUP_CODE) && !(await User.exists({ role: 'owner' }))

authRouter.get('/setup', wrap(async (_req, res) => ok(res, { open: await setupOpen() })))

/** Makes the first owner from the browser, for hosts without a terminal. Closed for good once an owner exists. */
authRouter.post('/setup', limit(15, 5, 'Too many attempts. Wait 15 minutes'), wrap(async (req, res) => {
  const input = z.object({ code: z.string().max(200), name: required(120, 'Name'), email, password: z.string().min(10, 'Use at least 10 characters').max(200), demoClient: z.boolean().default(false) }).parse(req.body)
  if (!(await setupOpen())) throw new AppError(403, 'SETUP_CLOSED', 'Setup is closed. Sign in instead')
  if (!safeEqual(sha256(input.code.trim()), sha256(env.SETUP_CODE!.trim()))) throw new AppError(401, 'BAD_CODE', 'That setup code is not right')
  await User.create({ name: input.name, email: input.email.toLowerCase(), role: 'owner', passwordHash: await hashPassword(input.password) })
  const clientLink = input.demoClient ? await createMagicLink((await addDemoClient())._id, 'invite') : undefined
  ok(res, { clientLink })
}))

/** Two tabs can refresh at the same moment; the loser presents a token that was valid a second ago. */
const GRACE_MS = 20_000

authRouter.post('/refresh', limit(1, 60), wrap(async (req, res) => {
  const ended = () => { clearAdminCookies(res); return new AppError(401, 'SESSION_ENDED', 'Sign in again') }
  const token: unknown = req.cookies?.sbn_refresh
  if (typeof token !== 'string') throw ended()
  const hash = sha256(token)

  const next = randomToken()
  const rotated = await User.findOneAndUpdate(
    { isActive: true, sessions: { $elemMatch: { tokenHash: hash, lastSeenAt: { $gt: new Date(Date.now() - REFRESH_MS) } } } },
    { $set: { 'sessions.$.tokenHash': sha256(next), 'sessions.$.previousTokenHash': hash, 'sessions.$.rotatedAt': new Date(), 'sessions.$.lastSeenAt': new Date() } },
    { returnDocument: 'after' },
  ).select('+sessions')
  if (rotated) {
    const session = rotated.sessions.find((s) => s.previousTokenHash === hash)!
    setAdminCookies(res, { id: String(rotated._id), sessionId: session.id }, next)
    return ok(res)
  }

  const reused = await User.findOne({ isActive: true, 'sessions.previousTokenHash': hash }).select('+sessions')
  const session = reused?.sessions.find((s) => s.previousTokenHash === hash)
  if (!reused || !session) throw ended()
  if (Date.now() - (session.rotatedAt?.getTime() ?? 0) < GRACE_MS) {
    setAdminCookies(res, { id: String(reused._id), sessionId: session.id })
    return ok(res)
  }
  // An old token turning up later means it was copied. End that session for everyone holding it.
  await User.updateOne({ _id: reused._id }, { $pull: { sessions: { id: session.id } } })
  console.warn(`[auth] refresh token reuse for ${reused._id}; session ended`)
  throw ended()
}))

authRouter.post('/logout', wrap(async (req, res) => {
  const token: unknown = req.cookies?.sbn_refresh
  if (typeof token === 'string') await User.updateOne({ 'sessions.tokenHash': sha256(token) }, { $pull: { sessions: { tokenHash: sha256(token) } } })
  if (req.body?.portal) clearClientCookie(res)
  else clearAdminCookies(res)
  ok(res)
}))

const LINK_MINUTES = 15

/** A one-time address that signs this client in. An invite is read whenever the client gets to it, so it lives longer. */
export async function createMagicLink(clientId: unknown, reason: 'login' | 'invite', site = env.CLIENT_URL[0]) {
  const minutes = reason === 'invite' ? 60 * 24 * 7 : LINK_MINUTES
  const token = randomToken()
  await MagicToken.create({ tokenHash: sha256(token), purpose: 'login', clientId: clientId as never, expiresAt: new Date(Date.now() + minutes * 60_000) })
  return `${site}/portal/verify#${token}`
}

export async function sendMagicLink(client: { _id: unknown; email: string; name: string }, reason: 'login' | 'invite') {
  const url = await createMagicLink(client._id, reason)
  return sendMail({
    to: client.email, template: `portal-${reason}`,
    subject: reason === 'invite' ? 'Your SBN Visuals project room is ready' : 'Your SBN Visuals sign-in link',
    heading: reason === 'invite' ? `${client.name}, your project room is ready` : 'Sign in to your project room',
    body: [reason === 'invite' ? 'Watch cuts, leave comments on the exact frame, approve versions and download final files, all in one place. There is no password to remember.' : 'Use the button below to sign in.'],
    action: { label: 'Open my project room', url },
    footnote: `This link works once and expires in ${reason === 'invite' ? '7 days' : `${LINK_MINUTES} minutes`}. If you did not expect it, ignore this email.`,
  })
}

authRouter.post('/magic-link', limit(15, 6, 'Too many sign-in links requested. Wait 15 minutes'), wrap(async (req, res) => {
  const { email: address } = z.object({ email }).parse(req.body)
  const client = await Client.findOne({ email: address.toLowerCase(), portalEnabled: true })
  if (client) {
    // Per-address limit too, so nobody can flood a client's inbox from many IPs.
    const recent = await MagicToken.countDocuments({ clientId: client._id, createdAt: { $gt: new Date(Date.now() - 15 * 60_000) } })
    if (recent < 3) void sendMagicLink(client, 'login').catch((e) => console.error('[auth] magic link', e))
  }
  // Same answer either way: this must not reveal who is a client.
  ok(res, { sent: true })
}))

authRouter.post('/magic-verify', limit(15, 20), wrap(async (req, res) => {
  const { token } = z.object({ token: z.string().min(20).max(100) }).parse(req.body)
  const used = await MagicToken.findOneAndUpdate(
    { tokenHash: sha256(token), purpose: 'login', usedAt: null, expiresAt: { $gt: new Date() } }, { usedAt: new Date(), ip: req.ip },
  )
  const client = used && (await Client.findOne({ _id: used.clientId, portalEnabled: true }))
  if (!client) throw new AppError(401, 'LINK_INVALID', 'This link has expired or was already used')
  setClientCookie(res, { id: String(client._id), sessionVersion: client.sessionVersion })
  ok(res, { name: client.name })
}))

authRouter.get('/me', wrap(async (req, res) => {
  const [admin, client] = await Promise.all([readAdmin(req), readClient(req, res)])
  ok(res, { admin, client })
}))
