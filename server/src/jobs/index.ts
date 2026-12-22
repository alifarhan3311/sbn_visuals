import cron from 'node-cron'
import { env } from '../config/env.js'
import { AiCache, Counter, MagicToken } from '../models/index.js'
import { aiState } from '../services/ai/budget.js'
import { embedAll } from '../services/ai/embeddings.js'
import { draftOutreach, sendDigest } from '../services/insight/index.js'
import { karachiDay } from '../utils/dates.js'

/** Runs a job once per day even when several copies of the API are up: the first to write the key wins. */
async function once(name: string, job: () => Promise<unknown>) {
  try {
    await Counter.create({ key: `job:${name}:${karachiDay(new Date())}`, value: 1 })
  } catch {
    return
  }
  try {
    console.log(`[jobs] ${name}`, (await job()) ?? 'done')
  } catch (error) {
    console.error(`[jobs] ${name} failed`, error)
  }
}

export function startJobs() {
  if (!env.CRON_ENABLED) return
  const at = (time: string, name: string, job: () => Promise<unknown>) => cron.schedule(time, () => void once(name, job), { timezone: 'Asia/Karachi' })
  at('0 0 * * *', 'token-reset', aiState)
  at('30 3 * * *', 're-embed', embedAll)
  at('0 4 * * *', 'cleanup', async () => {
    const now = new Date()
    await Promise.all([MagicToken.deleteMany({ expiresAt: { $lt: now } }), AiCache.deleteMany({ expiresAt: { $lt: now } }), Counter.deleteMany({ key: /^job:/, createdAt: { $lt: new Date(now.getTime() - 14 * 86_400_000) } })])
  })
  at('0 9 * * 1', 'digest', sendDigest)
  at('0 10 * * *', 'outreach-drafts', draftOutreach)
}
