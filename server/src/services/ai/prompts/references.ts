import { z } from 'zod'
import { definePrompt, HOUSE_RULES } from './base.js'

const line = z.string().max(300)
export const referencesPrompt = definePrompt({
  name: 'references', version: 1, maxTokens: 1200, temperature: 0.4,
  schema: z.object({
    lighting: line, grade: line, pacing: line.describe('Say "Not visible from stills" when only stills were given and nothing suggests it'), shotTypes: z.array(z.string().max(80)).max(6),
    approach: z.string().max(700).describe("How we'd shoot this: light, lens, location, grade"), searchTerms: z.string().max(160).describe('English words to find similar work in our portfolio'),
  }),
  system: `${HOUSE_RULES}
Look at the reference frames and describe the craft in them for a client who is not a filmmaker. Describe only what is visible. Do not identify people. Do not say the studio made these images.`,
})
