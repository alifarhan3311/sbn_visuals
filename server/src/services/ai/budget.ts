import { env } from '../../config/env.js'
import { getSettings, Settings } from '../../models/index.js'
import { DAY_MS, karachiDay } from '../../utils/dates.js'

const nextMidnight = () => new Date(new Date(`${karachiDay(new Date())}T00:00:00+05:00`).getTime() + DAY_MS)

/** Resets the counter at midnight Karachi time, even if the cron job was asleep. */
export async function aiState() {
  let settings = await getSettings()
  if (!settings.ai?.resetAt || settings.ai.resetAt <= new Date()) {
    settings = (await Settings.findOneAndUpdate(
      { key: 'main', $or: [{ 'ai.resetAt': null }, { 'ai.resetAt': { $lte: new Date() } }] },
      { 'ai.tokensUsedToday': 0, 'ai.resetAt': nextMidnight() },
      { returnDocument: 'after' },
    )) ?? (await getSettings())
  }
  // The environment sets a ceiling; the admin panel can only lower it.
  const budget = Math.min(settings.ai?.dailyTokenBudget ?? Infinity, env.AI_DAILY_TOKEN_BUDGET)
  const used = settings.ai?.tokensUsedToday ?? 0
  const configured = env.AI_ENABLED && Boolean(env.GEMINI_API_KEY)
  return { enabled: configured && settings.ai?.enabled !== false, configured, budget, used, withinBudget: used < budget }
}

export async function aiAvailable(): Promise<boolean> {
  const state = await aiState()
  return state.enabled && state.withinBudget
}

export const addTokens = (tokens: number) => Settings.updateOne({ key: 'main' }, { $inc: { 'ai.tokensUsedToday': tokens } })
