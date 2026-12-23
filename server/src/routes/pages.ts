import { readFile } from 'node:fs/promises'
import path from 'node:path'
import express, { Router, type Response } from 'express'
import { env } from '../config/env.js'
import { getSettings, Media, Project } from '../models/index.js'
import { wrap } from '../utils/http.js'

/**
 * Chat apps and search engines read a page's title and picture without running its scripts.
 * These routes send the same app, with the tags for that address already filled in.
 */
interface Meta { title: string; description?: string | null; path: string; image?: string | null; noindex?: boolean }

const escape = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const site = env.CLIENT_URL[0]!

export function withMeta(html: string, meta: Meta): string {
  const url = site + meta.path
  const image = new URL(meta.image || '/og.jpg', site).href
  const tag = (attr: string, key: string, value?: string | null) => (value ? `<meta ${attr}="${key}" content="${escape(value)}" />` : '')
  const tags = [
    `<title>${escape(meta.title)}</title>`, tag('name', 'description', meta.description), meta.noindex ? tag('name', 'robots', 'noindex') : '',
    tag('property', 'og:title', meta.title), tag('property', 'og:description', meta.description), tag('property', 'og:type', 'website'), tag('property', 'og:url', url),
    tag('property', 'og:image', image), tag('name', 'twitter:card', 'summary_large_image'), `<link rel="canonical" href="${escape(url)}" />`,
  ]
  const bare = html.replace(/<title>[\s\S]*?<\/title>|<meta (?:name="(?:description|robots|twitter:card)"|property="og:[\w:]+")[^>]*>|<link rel="canonical"[^>]*>/g, '')
  return bare.replace('</head>', () => `${tags.filter(Boolean).join('\n    ')}\n  </head>`)
}

let cached: { html: string; at: number } | null = null
/** The built index.html: from disk when this server also hosts the site, otherwise from the site's own address. */
async function template(): Promise<string> {
  if (env.CLIENT_DIST) return readFile(path.join(env.CLIENT_DIST, 'index.html'), 'utf8')
  // Short, because each deploy of the site renames the scripts this file points to.
  if (cached && Date.now() - cached.at < 30_000) return cached.html
  const res = await fetch(`${site}/index.html`, { signal: AbortSignal.timeout(5000) })
  if (!res.ok) throw new Error(`The site answered ${res.status} for index.html`)
  cached = { html: await res.text(), at: Date.now() }
  return cached.html
}

export const PAGE_CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' data:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
const send = (res: Response, html: string, status = 200) => void res.status(status).set({ 'Content-Security-Policy': PAGE_CSP, 'Cache-Control': 'public, max-age=0, must-revalidate' }).type('html').send(html)

const workPage = wrap(async (req, res) => {
  const slug = String(req.params.slug)
  let project
  try {
    project = await Project.findOne({ slug, status: 'published' }).populate('cover reel seo.ogImage').lean()
  } catch (error) {
    // Better the page without its own tags than an error message in place of the site.
    console.error('[pages]', error)
    return send(res, await template(), 503)
  }
  if (!project) return send(res, withMeta(await template(), { title: 'Clip not found | SBN Visuals', path: `/work/${encodeURIComponent(slug)}`, noindex: true }), 404)
  const p = project as any
  send(res, withMeta(await template(), {
    title: p.seo?.title || `${p.title} | SBN Visuals`, description: p.seo?.description || p.summary, path: `/work/${p.slug}`,
    image: p.seo?.ogImage?.url ?? p.cover?.posterUrl ?? p.cover?.url ?? p.reel?.posterUrl, noindex: p.isPlaceholder,
  }))
})

/** For a site hosted elsewhere, whose host passes /work/* here. */
export const pagesRouter = Router()
pagesRouter.get('/work/:slug', workPage)

/** For one server doing both jobs: the built site, with /api already handled before it. */
export function siteRouter(dist: string): Router {
  const router = Router()
  router.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y', fallthrough: false }))
  router.use(express.static(dist, { index: false, maxAge: '1h' }))
  router.get('/work/:slug', workPage)
  router.get('/', wrap(async (_req, res) => {
    const { seo } = await getSettings()
    const image = seo?.ogImage ? await Media.findOne({ _id: seo.ogImage }).lean() : null
    send(res, withMeta(await template(), { title: seo?.title || 'SBN Visuals | Visual production agency, Karachi', description: seo?.description || 'SBN Visuals shoots, cuts and grades commercials, brand films, events and social video in Karachi.', path: '/', image: image?.url }))
  }))
  router.get('*', wrap(async (req, res) => {
    const known = /^\/(admin|portal|moodboard)(\/|$)/.test(req.path)
    send(res, await template(), known ? 200 : 404)
  }))
  return router
}
