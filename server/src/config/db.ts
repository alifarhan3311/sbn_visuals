import mongoose from 'mongoose'
import { env } from './env.js'

/** Creates missing indexes. Never drops one, so it is safe on every start. */
async function syncIndexes() {
  for (const model of Object.values(mongoose.models)) {
    await model.createIndexes().catch((e) => console.error(`[db] indexes for ${model.modelName}: ${(e as Error).message}`))
  }
}

export type DbStatus = 'connected' | 'connecting' | 'disconnected' | 'not-configured'

const RETRY_MS = 5_000
let stopped = false

export function dbStatus(): DbStatus {
  if (mongoose.connection.readyState === 1) return 'connected'
  if (!env.MONGODB_URI) return 'not-configured'
  return mongoose.connection.readyState === 2 ? 'connecting' : 'disconnected'
}

/** Keeps trying until the first connection succeeds; the driver handles reconnects after that. */
export async function connectDb(): Promise<void> {
  if (!env.MONGODB_URI) {
    console.warn('[db] MONGODB_URI is not set; running without a database')
    return
  }
  // Fail fast instead of leaving requests hanging while the database is away.
  mongoose.set('bufferCommands', false)
  while (!stopped) {
    try {
      await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8_000, autoIndex: false })
      console.log('[db] connected')
      await syncIndexes()
      return
    } catch (error) {
      console.error(`[db] ${(error as Error).message}; retrying in ${RETRY_MS / 1000}s`)
      await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
    }
  }
}

export async function disconnectDb(): Promise<void> {
  stopped = true
  await mongoose.disconnect()
}
