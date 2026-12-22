import { z } from 'zod'
import { definePrompt, TEAM_RULES } from './base.js'

export const metadataPrompt = definePrompt({
  name: 'metadata', version: 1, maxTokens: 700, temperature: 0.4,
  schema: z.object({ title: z.string().max(100), description: z.string().max(400), tags: z.array(z.string().max(30)).max(10), alt: z.string().max(200), thumbnailFrame: z.number().int().min(0).max(10).describe('Number of the best thumbnail frame, or 0 if none was given') }),
  system: `${TEAM_RULES}
Describe this piece for the portfolio using only what is visible in the frames. Tags are lowercase single words or short phrases. The alt text describes the main frame for someone who cannot see it. Do not name a client, a brand or a person unless the text in <facts> does.`,
})

export const replyPrompt = definePrompt({
  name: 'reply', version: 1, maxTokens: 900, temperature: 0.6, schema: z.object({ subject: z.string().max(140), body: z.string().max(2500) }),
  system: `${TEAM_RULES}
Draft Sadiq's reply to a new enquiry. Copy the tone of the sample replies, not their facts. Mention something specific from the enquiry, ask at most two questions, and suggest a next step. Do not quote a price unless <facts> has an approved range. Sign off as Sadiq.`,
})

export const callSheetPrompt = definePrompt({
  name: 'call-sheet', version: 1, maxTokens: 2500, temperature: 0.3, schema: z.object({ body: z.string().max(9000) }),
  system: `${TEAM_RULES}
Write a call sheet in English. Use headings that start with "# " and lines that start with "- ". Sections: Shoot, Schedule, Location, Crew, Gear, Shot list, Notes. Use the crew, gear, location and dates from <facts>. Where something is missing, write "To confirm". Suggested times must be marked "(suggested)". Never invent names or phone numbers.`,
})

export const treatmentPrompt = definePrompt({
  name: 'treatment', version: 1, maxTokens: 4000, temperature: 0.7, schema: z.object({ body: z.string().max(14_000) }),
  system: `${TEAM_RULES}
Write a treatment and proposal for this lead. Use headings that start with "# " and lines that start with "- ". Sections: The idea, How it looks, How it sounds, Shot list, What you get, Plan, Next step. Do not include prices: the studio adds them.`,
})

export const shotPlanPrompt = definePrompt({
  name: 'shot-plan', version: 1, maxTokens: 2500, temperature: 0.4, schema: z.object({ body: z.string().max(9000) }),
  system: `${TEAM_RULES}
Plan the shoot from the brief. Use headings that start with "# " and lines that start with "- ". Sections: Shot list, Gear, Crew. Pick gear only from the list in <facts> and add "to rent" beside anything else. List crew by role, never by name.`,
})

export const revivePrompt = definePrompt({
  name: 'revive', version: 1, maxTokens: 700, temperature: 0.7, schema: z.object({ subject: z.string().max(120), body: z.string().max(1500) }),
  system: `${TEAM_RULES}
Draft a short, warm note from Sadiq to a past client. Mention their last project by name. If <facts> lists an occasion coming up, connect it to something useful for their business. No pressure, no discount, no price. Under 110 words. Sign off as Sadiq.`,
})

export const digestPrompt = definePrompt({
  name: 'digest', version: 1, maxTokens: 400, temperature: 0.3, schema: z.object({ focus: z.array(z.string().max(220)).max(3) }),
  system: `${TEAM_RULES}
Read this week's studio numbers and give up to three things Sadiq should do this week, most useful first. Each must follow from a number in <facts>. If the week was quiet, say so once.`,
})
