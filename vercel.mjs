/**
 * The site on Vercel, with the API on another host. Browsers only ever talk to the site's own
 * address and Vercel passes /api on, so sign-in cookies work without a shared domain.
 *
 * Set in Vercel, Settings, Environment Variables:
 *   API_ORIGIN     address of the API, such as https://sbn-visuals-api.onrender.com
 *   ORIGIN_SECRET  the same value as on the API
 *   VITE_SITE_URL  address of this site
 */
const missing = ['API_ORIGIN', 'ORIGIN_SECRET', 'VITE_SITE_URL'].filter((key) => !process.env[key]?.trim())
if (missing.length) throw new Error(`Empty or not set in Vercel, Environment Variables: ${missing.join(', ')}. ORIGIN_SECRET is the same value as on the API`)

const api = process.env.API_ORIGIN.trim().replace(/\/(api\/?)?$/, '')
if (!/^https:\/\/[^/]+$/.test(api)) throw new Error('Set API_ORIGIN in Vercel to the address of the API, such as https://sbn-visuals-api.onrender.com')

/** Vercel fills the secret in as it passes a request on, so it is never part of the site's files. */
const toApi = (src, dest) => ({
  src, dest: api + dest,
  transforms: [{ type: 'request.headers', op: 'set', target: { key: 'x-origin-secret' }, args: '$ORIGIN_SECRET', env: ['ORIGIN_SECRET'] }],
})
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; media-src 'self' https: blob:; font-src 'self' data:; connect-src 'self' https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

export const config = {
  framework: null,
  installCommand: 'npm ci',
  buildCommand: 'npm run build -w client',
  outputDirectory: 'client/dist',
  routes: [
    {
      src: '/(.*)', continue: true,
      headers: { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' },
    },
    { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
    // Answers here can belong to one signed-in person, so none may be stored and shared.
    { src: '/api/(.*)', headers: { 'x-vercel-enable-rewrite-caching': '0' }, continue: true },
    toApi('/api/(.*)', '/api/$1'),
    toApi('/sitemap\\.xml', '/api/sitemap.xml'),
    toApi('/work/([^/]+)', '/api/page/work/$1'),
    { handle: 'filesystem' },
    { src: '/assets/(.*)', status: 404 },
    { src: '/(.*)', dest: '/index.html' },
  ],
}
