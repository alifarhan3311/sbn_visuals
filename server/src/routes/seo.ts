import { Router } from 'express'
import { env } from '../config/env.js'
import { Project } from '../models/index.js'
import { wrap } from '../utils/http.js'

export const seoRouter = Router()

/** The site's /sitemap.xml is rewritten here at the hosting layer. */
seoRouter.get('/sitemap.xml', wrap(async (_req, res) => {
  const base = env.CLIENT_URL[0]
  // Demo entries are not real work, so search engines are not told about them.
  const projects = await Project.find({ status: 'published', isPlaceholder: { $ne: true } }).select('slug updatedAt').sort({ order: 1 }).lean()
  const urls = [
    `<url><loc>${base}/</loc></url>`,
    ...projects.map((p) => `<url><loc>${base}/work/${p.slug}</loc><lastmod>${p.updatedAt.toISOString().slice(0, 10)}</lastmod></url>`),
  ]
  res.type('application/xml').set('Cache-Control', 'public, max-age=3600')
    .send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`)
}))
