import { existsSync } from 'node:fs'
import { rename, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { assertLocalAllowed, classify, localReadAllowed, MAX_BYTES, UPLOAD_DIR } from '../services/media/index.js'
import { hmac, safeEqual } from '../utils/crypto.js'
import { AppError, notFound, wrap } from '../utils/http.js'

/** Development stand-in for Cloudinary: same signed-form upload, files on local disk. */
export const filesRouter = Router()

const NAME = /^sbn_(public|private)_[\w-]{16}\.[a-z0-9]{2,5}$/

const upload = multer({
  // As plain text, multer would create the folder on start, which a read-only server refuses.
  storage: multer.diskStorage({ destination: (_req, _file, cb) => cb(null, UPLOAD_DIR), filename: (req, _file, cb) => cb(null, `${req.params.name}.part`) }),
  limits: { fileSize: MAX_BYTES.video, files: 1 },
})

filesRouter.post('/:name', wrap(async (req, _res, next) => {
  assertLocalAllowed()
  const name = String(req.params.name)
  if (!NAME.test(name)) throw notFound('Upload')
  if (existsSync(join(UPLOAD_DIR, name))) throw new AppError(409, 'CONFLICT', 'Already uploaded')
  next()
}), upload.single('file'), wrap(async (req, res) => {
  const name = String(req.params.name)
  const part = join(UPLOAD_DIR, `${name}.part`)
  if (!req.file || typeof req.body.signature !== 'string' || !safeEqual(req.body.signature, hmac(`upload:${name}`))) {
    await unlink(part).catch(() => {})
    throw new AppError(403, 'FORBIDDEN', 'Upload not allowed')
  }
  await rename(part, join(UPLOAD_DIR, name))
  const { resourceType, format } = classify(name, req.file.size)
  // Same field names as Cloudinary's own response.
  res.json({ public_id: name, bytes: req.file.size, resource_type: resourceType, format, signature: hmac(`stored:${name}:${req.file.size}`) })
}))

filesRouter.get('/:name', wrap(async (req, res) => {
  assertLocalAllowed()
  const name = String(req.params.name)
  const path = join(UPLOAD_DIR, name)
  if (!NAME.test(name) || !(await stat(path).catch(() => null))) throw notFound('File')
  if (!localReadAllowed(name, req.query.expires, req.query.signature)) throw new AppError(403, 'LINK_EXPIRED', 'This link has expired')
  res.set('Cross-Origin-Resource-Policy', 'cross-origin')
  if (req.query.download) res.attachment(name)
  res.sendFile(path)
}))
