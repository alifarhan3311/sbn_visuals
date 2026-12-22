import { createApp } from './app.js'
import { connectDb, disconnectDb } from './config/db.js'
import { env } from './config/env.js'

const server = createApp().listen(env.PORT, () => {
  console.log(`[api] http://localhost:${env.PORT}/api (${env.NODE_ENV})`)
})
void connectDb()

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(async () => {
      await disconnectDb()
      process.exit(0)
    })
    setTimeout(() => process.exit(1), 10_000).unref()
  })
}
