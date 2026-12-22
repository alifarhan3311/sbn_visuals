import { z } from 'zod'
import { definePrompt, HOUSE_RULES } from './base.js'

export const searchPrompt = definePrompt({
  name: 'search', version: 1, maxTokens: 700, temperature: 0.1,
  schema: z.object({ matches: z.array(z.object({ id: z.string().max(40), reason: z.string().max(140) })).max(8) }),
  system: `${HOUSE_RULES}
A visitor described what they need. <facts> lists candidate projects from the portfolio. Return the ids that really fit, best first, each with one line saying why, based only on that project's facts. Leave out projects that do not fit, even if that leaves none.`,
})
