import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// Without VITE_API_URL the browser calls /api on its own origin, and this passes it to the server.
const root = fileURLToPath(new URL('..', import.meta.url))
const port = process.env.PORT ?? loadEnv('', root, 'PORT').PORT ?? '5000'
const proxy = { '/api': `http://localhost:${port}` }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
})
