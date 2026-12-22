import { z } from 'zod'
import { definePrompt, HOUSE_RULES } from './base.js'

export const teaserPrompt = definePrompt({
  name: 'teaser', version: 1, maxTokens: 900, temperature: 0.9,
  schema: z.object({
    hook: z.string().max(140).describe('One line the film could open on'),
    shots: z.array(z.object({ title: z.string().max(60), description: z.string().max(260), camera: z.string().max(120).describe('Lens, move or light, in a few words') })).length(3),
  }),
  system: `${HOUSE_RULES}
Sketch a three-shot concept for the visitor's brand. Make it specific to what they sell and filmable in Karachi with a small crew. It is a starting idea, not a promise. Do not claim to know anything about the brand beyond what they wrote.`,
})
