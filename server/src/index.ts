import { createApp } from './app.js'
import { connectDb, disconnectDb } from './config/db.js'
import { env } from './config/env.js'
import { startJobs } from './jobs/index.js'
import { refreshOldDemo } from './services/demo.js'
import { ensureVectorIndexes } from './services/ai/embeddings.js'

const server = createApp().listen(env.PORT, () => {
  console.log(`[api] http://localhost:${env.PORT}/api (${env.NODE_ENV})`)
})
void connectDb().then(async () => {
  if (!env.MONGODB_URI) return
  await refreshOldDemo().catch((err) => console.error('[demo] could not replace the old demo entries', err))
  startJobs()
  if (env.AI_ENABLED && env.GEMINI_API_KEY) await ensureVectorIndexes()
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await disconnectDb()
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10_000).unref()
  })
}
