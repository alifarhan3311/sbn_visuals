import { z } from 'zod'
import { definePrompt, HOUSE_RULES } from './base.js'

const list = (max: number) => z.array(z.string().max(200)).max(max)
export const briefSchema = z.object({
  question: z.string().max(240).describe('One clarifying question, or an empty string when the brief is complete enough'),
  suggestions: list(4).describe('Two to four short example answers to the question, or empty'),
  brief: z.object({
    objective: z.string().max(600), audience: z.string().max(300), deliverables: list(8), formats: list(6).describe('Such as 16:9, 9:16, stills'),
    shotTypes: list(8), references: list(6).describe('Only references the visitor named'), timeline: z.string().max(200).describe('Only what the visitor said, or empty'),
  }),
  serviceSlug: z.string().max(120).describe('Slug of the best matching service in <facts>, or empty'),
  locationCount: z.number().int().min(1).max(50),
})

export const briefPrompt = definePrompt({
  name: 'brief', version: 1, schema: briefSchema, maxTokens: 1600, temperature: 0.3,
  system: `${HOUSE_RULES}
Turn a visitor's rough idea into a production brief.
Fill every field you can from what they said. You may suggest sensible shot types. Leave audience or timeline empty if they did not say.
Ask one question only when the answer would change the shoot: what it is for, where it will be shown, how many locations, or when. Do not ask about budget, and do not repeat a question already answered.
When <remaining_questions> is 0, question must be an empty string.`,
})
