import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { env } from '../../config/env.js'
import { aiMediaUrls, UPLOAD_DIR } from '../media/index.js'
import type { Media } from './provider.js'

const MAX_BYTES = 14_000_000
interface Stored { provider?: string | null; publicId: string; resourceType?: string | null; access?: string | null; format?: string | null; url?: string | null; duration?: number | null; posterUrl?: string | null }
const MIME: Record<string, string> = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg' }

async function load(url: string, fallbackType: string): Promise<Media | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
  const bytes = Number(res.headers.get('content-length') ?? 0)
  if (!res.ok || bytes > MAX_BYTES) return null
  const data = Buffer.from(await res.arrayBuffer())
  return data.length > MAX_BYTES ? null : { mimeType: res.headers.get('content-type')?.split(';')[0] || fallbackType, data: data.toString('base64') }
}
async function fromDisk(m: Stored): Promise<Media | null> {
  const file = await readFile(path.join(UPLOAD_DIR, path.basename(m.publicId))).catch(() => null)
  return file && file.length <= MAX_BYTES ? { mimeType: MIME[path.extname(m.publicId).slice(1)] ?? 'application/octet-stream', data: file.toString('base64') } : null
}
const own = (url: string) => (url.startsWith('/') ? `${env.CLIENT_URL[0]}${url}` : url)

/** Frames for the model to look at, with the second each one was taken at. Small local files go in whole. */
export async function frames(m: Stored): Promise<{ media: Media[]; seconds: number[] }> {
  if (m.provider === 'cloudinary') {
    const list = aiMediaUrls(m).frames
    const media = await Promise.all(list.map((f) => load(f.url, 'image/jpeg')))
    const good = list.map((f, i) => ({ ...f, media: media[i] })).filter((f) => f.media)
    return { media: good.map((f) => f.media!), seconds: good.map((f) => f.seconds) }
  }
  const file = m.provider === 'local' ? await fromDisk(m) : await load(own(m.resourceType === 'video' ? (m.posterUrl ?? m.url!) : m.url!), 'image/webp')
  return { media: file ? [file] : [], seconds: [] }
}

/** The sound of a video: Cloudinary extracts it; small local files go in whole. */
export async function audio(m: Stored): Promise<Media | null> {
  if (m.provider === 'cloudinary') return load(aiMediaUrls(m).audio, 'audio/mpeg')
  return m.provider === 'local' ? fromDisk(m) : m.url ? load(own(m.url), 'video/mp4') : null
}
