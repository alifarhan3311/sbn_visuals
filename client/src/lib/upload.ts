import { api } from './api'

interface Signed { provider: 'cloudinary' | 'local'; url: string; resourceType: 'image' | 'video' | 'raw'; fields: Record<string, string | number | boolean> }
interface Stored { public_id: string; version?: number; signature: string; bytes: number; resource_type: 'image' | 'video' | 'raw'; format?: string; width?: number; height?: number; duration?: number }

/** Reads size and length in the browser, for storage that does not report them. */
function probe(file: File): Promise<{ width?: number; height?: number; duration?: number }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const done = (value: { width?: number; height?: number; duration?: number }) => { URL.revokeObjectURL(url); resolve(value) }
    setTimeout(() => done({}), 5000)
    if (file.type.startsWith('image/')) {
      const img = new Image()
      img.onload = () => done({ width: img.naturalWidth, height: img.naturalHeight })
      img.onerror = () => done({})
      img.src = url
    } else if (file.type.startsWith('video/')) {
      const v = document.createElement('video')
      v.preload = 'metadata'
      v.onloadedmetadata = () => done({ width: v.videoWidth, height: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : undefined })
      v.onerror = () => done({})
      v.src = url
    } else done({})
  })
}

/**
 * Signed direct upload. The API only signs and records; the file goes straight from the
 * browser to storage.
 */
export async function uploadFile<T>(file: File, { signPath, savePath, access, onProgress }: { signPath: string; savePath: string; access: 'public' | 'private'; onProgress?: (fraction: number) => void }): Promise<T> {
  const signed = await api.post<Signed>(signPath, { filename: file.name, bytes: file.size, access })
  const form = new FormData()
  for (const [key, value] of Object.entries(signed.fields)) form.append(key, String(value))
  form.append('file', file)
  const [stored, size] = await Promise.all([
    new Promise<Stored>((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', signed.url)
      xhr.responseType = 'json'
      xhr.upload.onprogress = (e) => onProgress?.(e.loaded / e.total)
      xhr.onload = () => (xhr.status < 300 ? resolve(xhr.response as Stored) : reject(new Error(xhr.response?.error?.message ?? `${file.name} did not upload`)))
      xhr.onerror = () => reject(new Error(`${file.name} did not upload. Check your connection`))
      xhr.send(form)
    }),
    probe(file),
  ])
  return api.post<T>(savePath, {
    provider: signed.provider, publicId: stored.public_id, version: stored.version, signature: stored.signature, bytes: stored.bytes, resourceType: stored.resource_type, format: stored.format, access,
    width: stored.width ?? size.width, height: stored.height ?? size.height, duration: stored.duration ?? size.duration, originalName: file.name,
  })
}
