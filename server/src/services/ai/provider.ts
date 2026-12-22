import { env } from '../../config/env.js'

export interface Media { mimeType: string; data: string }
export interface Usage { model: string; promptTokens: number; completionTokens: number }
export class ProviderError extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}

export const GEMINI_MODEL = env.GEMINI_MODEL ?? 'gemini-3.1-flash-lite'
export const GROQ_MODEL = env.GROQ_MODEL ?? 'openai/gpt-oss-20b'
const EMBEDDING_MODEL = 'gemini-embedding-2'
const WHISPER_MODEL = 'whisper-large-v3-turbo'
export const EMBEDDING_SIZE = 768

/** USD per million tokens, from ai.google.dev/gemini-api/docs/pricing. Models not listed are logged without a cost. */
const PRICE: Record<string, { input: number; output: number }> = {
  'gemini-3.1-flash-lite': { input: 0.25, output: 1.5 }, 'gemini-3.5-flash': { input: 1.5, output: 9 }, 'gemini-embedding-2': { input: 0.2, output: 0 },
}
export const costOf = (u: Usage) => {
  const price = PRICE[u.model]
  return price && (u.promptTokens * price.input + u.completionTokens * price.output) / 1e6
}

async function gemini(path: string, body: unknown, timeoutMs: number): Promise<Response> {
  const res = await fetch(`${env.GEMINI_BASE_URL}/models/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY! }, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs),
  })
  if (!res.ok) throw new ProviderError(`HTTP_${res.status}`, (await res.text()).slice(0, 300))
  return res
}

const usageOf = (json: any, model: string): Usage => ({
  model, promptTokens: json?.usageMetadata?.promptTokenCount ?? 0,
  completionTokens: (json?.usageMetadata?.candidatesTokenCount ?? 0) + (json?.usageMetadata?.thoughtsTokenCount ?? 0),
})
const textOf = (json: any): string => (json?.candidates?.[0]?.content?.parts ?? []).filter((p: any) => !p.thought).map((p: any) => p.text ?? '').join('')

interface Request { system: string; user: string; media?: Media[]; schema: Record<string, unknown>; maxTokens: number; temperature: number }

/** One JSON answer. */
export async function generateJson({ system, user, media = [], schema, maxTokens, temperature }: Request): Promise<{ text: string; usage: Usage }> {
  const body = (format: object) => ({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [...media.map((m) => ({ inlineData: m })), { text: user }] }],
    generationConfig: { maxOutputTokens: maxTokens, temperature, ...format },
  })
  const send = (format: object) => gemini(`${GEMINI_MODEL}:generateContent`, body(format), 60_000)
  const res = await send({ responseFormat: { text: { mimeType: 'application/json', schema } } }).catch((error) => {
    // Older models only know the previous name for this setting.
    if (error instanceof ProviderError && error.code === 'HTTP_400') return send({ responseMimeType: 'application/json', responseJsonSchema: schema })
    throw error
  })
  const json = await res.json()
  return { text: textOf(json), usage: usageOf(json, GEMINI_MODEL) }
}

async function* sse(res: Response): AsyncGenerator<any> {
  const decoder = new TextDecoder()
  let buffer = ''
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true })
    const lines = buffer.split(/\r?\n/)
    buffer = lines.pop()!
    for (const line of lines) if (line.startsWith('data:') && !line.includes('[DONE]')) yield JSON.parse(line.slice(5))
  }
}

export interface Turn { role: 'user' | 'assistant'; content: string }

/** Streams plain text. Groq when it is configured, because it answers faster; otherwise Gemini. */
export async function* streamChat({ system, turns, maxTokens }: { system: string; turns: Turn[]; maxTokens: number }, onUsage: (u: Usage) => void): AsyncGenerator<string> {
  if (env.GROQ_API_KEY) {
    const res = await fetch(`${env.GROQ_BASE_URL}/chat/completions`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` }, signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({ model: GROQ_MODEL, stream: true, stream_options: { include_usage: true }, max_completion_tokens: maxTokens, temperature: 0.3, messages: [{ role: 'system', content: system }, ...turns] }),
    })
    if (!res.ok) throw new ProviderError(`HTTP_${res.status}`, (await res.text()).slice(0, 300))
    for await (const event of sse(res)) {
      const usage = event.usage ?? event.x_groq?.usage
      if (usage) onUsage({ model: GROQ_MODEL, promptTokens: usage.prompt_tokens ?? 0, completionTokens: usage.completion_tokens ?? 0 })
      const text = event.choices?.[0]?.delta?.content
      if (text) yield text
    }
    return
  }
  const res = await gemini(`${GEMINI_MODEL}:streamGenerateContent?alt=sse`, {
    systemInstruction: { parts: [{ text: system }] }, generationConfig: { maxOutputTokens: maxTokens, temperature: 0.3 },
    contents: turns.map((t) => ({ role: t.role === 'user' ? 'user' : 'model', parts: [{ text: t.content }] })),
  }, 45_000)
  for await (const event of sse(res)) {
    if (event.usageMetadata) onUsage(usageOf(event, GEMINI_MODEL))
    const text = textOf(event)
    if (text) yield text
  }
}

/** This model takes its task as a prefix in the text, not as a parameter. */
export async function embed(text: string, as: 'query' | { title: string }): Promise<{ values: number[]; usage: Usage }> {
  const content = as === 'query' ? `task: search result | query: ${text}` : `title: ${as.title} | text: ${text}`
  const res = await gemini(`${EMBEDDING_MODEL}:embedContent`, { content: { parts: [{ text: content.slice(0, 8000) }] }, output_dimensionality: EMBEDDING_SIZE }, 15_000)
  const json: any = await res.json()
  const values = json?.embedding?.values ?? json?.embeddings?.[0]?.values
  if (!Array.isArray(values) || values.length !== EMBEDDING_SIZE) throw new ProviderError('BAD_EMBEDDING', 'Unexpected embedding response')
  return { values, usage: { model: EMBEDDING_MODEL, promptTokens: json.usageMetadata?.promptTokenCount ?? Math.ceil(content.length / 4), completionTokens: 0 } }
}

/** Speech to text with timings. Null when Groq is not configured; the caller then uses Gemini. */
export async function whisper(audio: Media): Promise<{ text: string; language: string; segments: { start: number; end: number; text: string }[] } | null> {
  if (!env.GROQ_API_KEY) return null
  const form = new FormData()
  form.set('model', WHISPER_MODEL)
  form.set('response_format', 'verbose_json')
  form.set('file', new Blob([Buffer.from(audio.data, 'base64')], { type: audio.mimeType }), `audio.${audio.mimeType.split('/')[1]?.split(';')[0] ?? 'webm'}`)
  const res = await fetch(`${env.GROQ_BASE_URL}/audio/transcriptions`, { method: 'POST', headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` }, body: form, signal: AbortSignal.timeout(120_000) })
  if (!res.ok) throw new ProviderError(`HTTP_${res.status}`, (await res.text()).slice(0, 300))
  const json: any = await res.json()
  return { text: json.text ?? '', language: json.language ?? '', segments: (json.segments ?? []).map((s: any) => ({ start: s.start, end: s.end, text: String(s.text).trim() })) }
}
export { WHISPER_MODEL }
