import { z } from 'zod'
import { definePrompt, HOUSE_RULES } from './base.js'

export const clarifyPrompt = definePrompt({
  name: 'clarify', version: 1, maxTokens: 400, temperature: 0.4,
  schema: z.object({ isVague: z.boolean(), options: z.array(z.string().max(160)).max(3) }),
  system: `${HOUSE_RULES}
A client left a comment on a video cut. Decide if an editor could act on it without asking anything. "Make it punchier" is vague. "Logo is too small" and "cut this shot" are not.
If it is vague, give exactly three different, concrete edit instructions it might mean, written as the client's own comment, such as "Cut 0.4 seconds earlier here". Edit amounts are allowed. If it is not vague, return no options.`,
})
