import { z } from 'zod'
import { definePrompt, TEAM_RULES } from './base.js'

export const changeSummaryPrompt = definePrompt({
  name: 'change-summary', version: 1, maxTokens: 400, temperature: 0.3, schema: z.object({ text: z.string().max(900) }),
  system: `${TEAM_RULES}
Write one short paragraph telling the client what changed in the new version. Use only the team's notes and the comments marked resolved. Do not claim that open comments were handled.`,
})

export const statusPrompt = definePrompt({
  name: 'status', version: 1, maxTokens: 160, temperature: 0.5, schema: z.object({ text: z.string().max(200) }),
  system: `${TEAM_RULES}
Write one friendly, factual sentence for the client on where their project stands, such as "Grade in progress, v2 lands Thursday." Use only the stage and dates in <facts>. Write it in English.`,
})

const srtLine = z.object({ start: z.number().min(0), end: z.number().min(0), text: z.string().max(300) })
export const transcriptPrompt = definePrompt({
  name: 'transcript', version: 1, maxTokens: 16_000, temperature: 0, schema: z.object({ language: z.string().max(20), segments: z.array(srtLine).max(2000) }),
  system: `${TEAM_RULES}
Transcribe the speech exactly as spoken, in its own language. Times are seconds from the start. Keep each segment under 6 seconds and 80 characters. Leave out music and noise. If there is no speech, return no segments.`,
})
export const translatePrompt = definePrompt({
  name: 'translate-subtitles', version: 1, maxTokens: 16_000, temperature: 0.2, schema: z.object({ lines: z.array(z.string().max(400)).max(2000) }),
  system: `${TEAM_RULES}
Translate numbered subtitle lines into the language named in <facts>. Return the same number of lines in the same order. Urdu must be in Urdu script. Keep names and brand names as they are. Keep lines short enough to read.`,
})

export const cutdownsPrompt = definePrompt({
  name: 'cutdowns', version: 1, maxTokens: 900, temperature: 0.4,
  schema: z.object({ cutdowns: z.array(z.object({ label: z.string().max(60), startSeconds: z.number().min(0), endSeconds: z.number().min(0), reason: z.string().max(240) })).max(5) }),
  system: `${TEAM_RULES}
Suggest which stretches of the master to use for a 30 second cut, a 15 second cut and a vertical hook under 8 seconds. Use continuous stretches inside the film's length. Say why each one works. An editor decides.`,
})
