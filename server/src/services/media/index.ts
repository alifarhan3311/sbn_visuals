import { mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { v2 as cloudinary } from 'cloudinary'
import { env } from '../../config/env.js'
import { AppError, badRequest } from '../../utils/http.js'
import { hmac, randomToken, safeEqual } from '../../utils/crypto.js'

/**
 * Two storage drivers behind one interface. Cloudinary is the real one: browsers upload
 * straight to it with a signed form. The local driver keeps files on disk so the whole
 * product can be run without an account; it refuses to work in production.
 */
export const useCloudinary = Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)
if (useCloudinary) {
  cloudinary.config({ cloud_name: env.CLOUDINARY_CLOUD_NAME, api_key: env.CLOUDINARY_API_KEY, api_secret: env.CLOUDINARY_API_SECRET, secure: true })
}

export const UPLOAD_DIR = fileURLToPath(new URL('../../../.uploads', import.meta.url))
if (!useCloudinary && !env.isProduction) mkdirSync(UPLOAD_DIR, { recursive: true })

export type Access = 'public' | 'private'
export type ResourceType = 'image' | 'video' | 'raw'

const ALLOWED: Record<ResourceType, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'],
  video: ['mp4', 'mov', 'webm', 'm4v', 'mp3', 'wav', 'm4a'],
  raw: ['pdf', 'zip', 'doc', 'docx', 'txt', 'ai', 'eps', 'srt'],
}
export const MAX_BYTES: Record<ResourceType, number> = { image: 25e6, video: 2e9, raw: 100e6 }

export function classify(filename: string, bytes: number): { resourceType: ResourceType; format: string } {
  const format = filename.split('.').pop()?.toLowerCase() ?? ''
  const resourceType = (Object.keys(ALLOWED) as ResourceType[]).find((type) => ALLOWED[type].includes(format))
  if (!resourceType) throw badRequest(`.${format} files are not supported`)
  if (bytes > MAX_BYTES[resourceType]) throw badRequest(`That file is too large. The limit is ${MAX_BYTES[resourceType] / 1e6} MB`)
  return { resourceType, format }
}

/** Everything the browser needs to POST the file itself. */
export function signUpload({ filename, bytes, access }: { filename: string; bytes: number; access: Access }) {
  const { resourceType, format } = classify(filename, bytes)
  const publicId = `sbn/${access}/${randomToken(12)}`
  if (useCloudinary) {
    const params = {
      public_id: publicId,
      timestamp: Math.round(Date.now() / 1000),
      type: access === 'private' ? 'authenticated' : 'upload',
      allowed_formats: ALLOWED[resourceType].join(','),
      ...(resourceType === 'video' && access === 'public'
        ? { eager: 'c_limit,w_1280,q_auto/mp4|c_limit,w_1280,q_auto,vc_vp9/webm', eager_async: true }
        : {}),
    }
    const signature = cloudinary.utils.api_sign_request(params, env.CLOUDINARY_API_SECRET!)
    return {
      provider: 'cloudinary' as const, resourceType,
      url: `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`,
      fields: { ...params, api_key: env.CLOUDINARY_API_KEY!, signature } as Record<string, unknown>,
    }
  }
  assertLocalAllowed()
  const name = `${publicId.replaceAll('/', '_')}.${format}`
  return {
    provider: 'local' as const, resourceType, url: `${env.API_URL}/api/files/${name}`,
    fields: { signature: hmac(`upload:${name}`) } as Record<string, unknown>,
  }
}

export function assertLocalAllowed() {
  if (env.isProduction) throw new AppError(503, 'MEDIA_NOT_CONFIGURED', 'Uploads are not set up yet: add the Cloudinary keys')
}

/** Checks that an upload result really came from our storage before it is saved. */
export function verifyUploadResult(result: UploadResult): boolean {
  if (result.provider === 'local') return !env.isProduction && safeEqual(result.signature, hmac(`stored:${result.publicId}:${result.bytes}`))
  if (!useCloudinary) return false
  return safeEqual(result.signature, cloudinary.utils.api_sign_request({ public_id: result.publicId, version: result.version }, env.CLOUDINARY_API_SECRET!))
}

export interface UploadResult {
  provider: 'cloudinary' | 'local'
  publicId: string
  version?: number
  signature: string
  bytes: number
}

const cld = (publicId: string, options: object) => cloudinary.url(publicId, { secure: true, ...options })

/** Derived renditions. Cloudinary builds each one the first time it is requested. */
export function buildUrls(m: { provider: string; publicId: string; resourceType: ResourceType; access: Access; format: string; version?: number }) {
  if (m.provider === 'local') {
    const url = `${env.API_URL}/api/files/${m.publicId}`
    return { url, secureUrl: url, posterUrl: undefined, variants: [] }
  }
  const base = { resource_type: m.resourceType, version: m.version }
  // Private files get their links at request time, see signedUrl.
  if (m.access === 'private') return { url: undefined, secureUrl: undefined, posterUrl: undefined, variants: [] }
  if (m.resourceType === 'raw') return { url: cld(m.publicId, base), secureUrl: cld(m.publicId, base), posterUrl: undefined, variants: [] }
  if (m.resourceType === 'image') {
    const url = cld(m.publicId, { ...base, transformation: [{ crop: 'limit', width: 2400, quality: 'auto', fetch_format: 'auto' }] })
    return {
      url, secureUrl: url, posterUrl: cld(m.publicId, { ...base, transformation: [{ crop: 'limit', width: 960, quality: 'auto', fetch_format: 'auto' }] }),
      variants: [],
    }
  }
  const video = (transformation: object, format = 'mp4') => cld(m.publicId, { ...base, format, transformation: [{ quality: 'auto', ...transformation }] })
  const url = video({ crop: 'limit', width: 1280 })
  return {
    url, secureUrl: url,
    posterUrl: cld(m.publicId, { ...base, format: 'jpg', transformation: [{ start_offset: 'auto', crop: 'limit', width: 1280, quality: 'auto', fetch_format: 'auto' }] }),
    variants: [
      { label: '4k' as const, url: video({ crop: 'limit', width: 3840 }) },
      { label: '1080' as const, url: video({ crop: 'limit', width: 1920 }) },
      { label: '720' as const, url: url },
      { label: 'vertical' as const, url: video({ crop: 'fill', gravity: 'auto', width: 1080, height: 1920 }) },
      { label: 'webm' as const, url: video({ crop: 'limit', width: 1280, video_codec: 'vp9' }, 'webm') },
    ],
  }
}

interface StoredMedia { provider?: string | null; publicId: string; resourceType?: string | null; access?: string | null; format?: string | null; url?: string | null }

const VARIANT_SIZE: Record<string, object> = {
  '4k': { crop: 'limit', width: 3840 }, '1080': { crop: 'limit', width: 1920 }, '720': { crop: 'limit', width: 1280 },
  vertical: { crop: 'fill', gravity: 'auto', width: 1080, height: 1920 },
}

/** Playback link for a private file, or the plain URL of a public one. */
export function playbackUrl(m: StoredMedia, minutes = 120): string | undefined {
  if (m.provider === 'local' && m.access === 'private') return localSigned(m.publicId, minutes)
  if (m.provider === 'cloudinary' && m.access === 'private') {
    if (m.resourceType === 'raw') return downloadUrl(m, undefined, minutes)
    return cld(m.publicId, {
      resource_type: m.resourceType, type: 'authenticated', sign_url: true, format: m.resourceType === 'video' ? 'mp4' : m.format,
      transformation: [{ crop: 'limit', width: 1920, quality: 'auto' }],
    })
  }
  return m.url ?? undefined
}

/** Link that expires and saves the file instead of opening it. */
export function downloadUrl(m: StoredMedia, variant?: string, minutes = 15): string | undefined {
  if (m.provider === 'local') return `${localSigned(m.publicId, minutes)}&download=1`
  if (m.provider !== 'cloudinary') return m.url ?? undefined
  const type = m.access === 'private' ? 'authenticated' : 'upload'
  if (variant && VARIANT_SIZE[variant] && m.resourceType === 'video') {
    return cld(m.publicId, { resource_type: 'video', type, sign_url: true, format: 'mp4', transformation: [{ ...VARIANT_SIZE[variant], quality: 'auto:best', flags: 'attachment' }] })
  }
  return cloudinary.utils.private_download_url(m.publicId, m.resourceType === 'raw' ? '' : (m.format ?? ''), {
    resource_type: m.resourceType as ResourceType, type, attachment: true, expires_at: Math.round(Date.now() / 1000) + minutes * 60,
  })
}

function localSigned(name: string, minutes: number) {
  const expires = Date.now() + minutes * 60_000
  return `${env.API_URL}/api/files/${name}?expires=${expires}&signature=${hmac(`read:${name}:${expires}`)}`
}

export const localReadAllowed = (name: string, expires: unknown, signature: unknown) =>
  name.startsWith('sbn_public_') ||
  (typeof expires === 'string' && typeof signature === 'string' && Number(expires) > Date.now() && safeEqual(signature, hmac(`read:${name}:${expires}`)))

const deliveryType = (m: StoredMedia) => (m.access === 'private' ? 'authenticated' : 'upload')

/** Small stills and a sound file for the AI layer, made by Cloudinary on request. */
export function aiMediaUrls(m: StoredMedia & { duration?: number | null }) {
  const base = { resource_type: m.resourceType ?? 'image', type: deliveryType(m), sign_url: true }
  const small = { crop: 'limit', width: 768, quality: 'auto' }
  const seconds = m.resourceType === 'video' ? [0.08, 0.25, 0.45, 0.65, 0.85].map((f) => Math.round(f * (m.duration ?? 10) * 10) / 10) : [0]
  return {
    frames: seconds.map((s) => ({ seconds: s, url: cld(m.publicId, { ...base, format: 'jpg', transformation: [m.resourceType === 'video' ? { start_offset: s, ...small } : small] }) })),
    audio: cld(m.publicId, { ...base, format: 'mp3', transformation: [{ audio_codec: 'mp3', bit_rate: '64k' }] }),
  }
}

/** Video with the subtitles drawn into the picture. Cloudinary only; null with the local driver. */
export async function burnSubtitles(m: StoredMedia, srt: string, lang: 'en' | 'ur'): Promise<string | null> {
  if (!useCloudinary || m.provider !== 'cloudinary') return null
  const file = await cloudinary.uploader.upload(`data:text/plain;base64,${Buffer.from(srt).toString('base64')}`, { resource_type: 'raw', public_id: `sbn/subtitles/${randomToken(12)}.srt`, type: deliveryType(m) })
  const font = lang === 'ur' ? 'Noto Naskh Arabic' : 'Arial'
  return cld(m.publicId, {
    resource_type: 'video', type: deliveryType(m), sign_url: true, format: 'mp4',
    transformation: [{ crop: 'limit', width: 1920, quality: 'auto' }, { overlay: { resource_type: 'subtitles', type: deliveryType(m), public_id: file.public_id, font_family: font, font_size: 32 } }, { flags: 'layer_apply' }],
  })
}
