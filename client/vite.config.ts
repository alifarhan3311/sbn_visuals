import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type Plugin } from 'vite'

// Without VITE_API_URL the browser calls /api on its own origin, and this passes it to the server.
const root = fileURLToPath(new URL('..', import.meta.url))
const port = process.env.PORT ?? loadEnv('', root, 'PORT').PORT ?? '5000'
const proxy = { '/api': `http://localhost:${port}` }

/** Fills in the addresses that crawlers need in full. */
const siteAddress = (): Plugin => {
  let site = ''
  return {
    name: 'site-address',
    configResolved: (config) => { site = (config.env.VITE_SITE_URL ?? '').replace(/\/$/, '') },
    transformIndexHtml: (html) => html.replaceAll('__SITE__', site),
    generateBundle() { this.emitFile({ type: 'asset', fileName: 'robots.txt', source: `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /portal\nDisallow: /moodboard\n${site && `\nSitemap: ${site}/sitemap.xml\n`}` }) },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), siteAddress()],
  envDir: '..',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
})
