import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Without VITE_API_URL the browser calls /api on its own origin, and this passes it to the server.
const proxy = { '/api': 'http://localhost:5000' }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envDir: '..',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { port: 5173, strictPort: true, proxy },
  preview: { port: 5173, strictPort: true, proxy },
})
