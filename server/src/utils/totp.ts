import { createHmac, randomBytes } from 'node:crypto'
import { safeEqual } from './crypto.js'

/** RFC 6238 time-based codes: SHA-1, six digits, 30 seconds. What every authenticator app expects. */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export const newTotpSecret = () => Array.from(randomBytes(32), (b) => ALPHABET[b & 31]).join('')

function decode(secret: string): Buffer {
  let bits = ''
  for (const c of secret) bits += ALPHABET.indexOf(c).toString(2).padStart(5, '0')
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)))
}

export function totp(secret: string, step: number): string {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const digest = createHmac('sha1', decode(secret)).update(counter).digest()
  const offset = digest[19]! & 15
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}

/** Returns the matching time step, allowing one step of clock drift. Null when the code is wrong. */
export function checkTotp(secret: string, code: string, now = Date.now()): number | null {
  const step = Math.floor(now / 30_000)
  return [0, -1, 1].map((d) => step + d).find((s) => safeEqual(totp(secret, s), code)) ?? null
}

export const totpUri = (secret: string, email: string) => `otpauth://totp/${encodeURIComponent(`SBN Visuals:${email}`)}?secret=${secret}&issuer=SBN%20Visuals`
