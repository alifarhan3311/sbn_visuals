import { z } from 'zod'
import { definePrompt, TEAM_RULES } from './base.js'

export const tasksPrompt = definePrompt({
  name: 'tasks', version: 1, maxTokens: 3000, temperature: 0.1,
  schema: z.object({
    summary: z.string().max(400),
    tasks: z.array(z.object({
      group: z.enum(['color', 'audio', 'cut', 'graphics', 'other']), priority: z.enum(['high', 'medium', 'low']), task: z.string().max(300).describe('One instruction an editor can follow, in English'),
      commentIds: z.array(z.string().max(40)).min(1),
    })).max(80),
  }),
  system: `${TEAM_RULES}
Turn client review comments into an edit list for the editor. Merge comments that ask for the same thing. Every comment id must appear in exactly one task. High priority: wrong facts, names, logos, legal, or something the client says is a must. Keep the client's meaning; if two comments contradict each other, say so in the task.`,
})
