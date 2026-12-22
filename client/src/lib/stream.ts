import { api, ApiError } from './api'

/** Reads a typed event stream from a POST request. Resolves when the server says it is done. */
export async function stream(path: string, body: unknown, on: (event: string, data: any) => void, signal?: AbortSignal): Promise<void> {
  let res: Response
  try {
    res = await fetch(`${api.base}${path}`, { method: 'POST', credentials: 'include', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection and try again.')
  }
  if (!res.ok || !res.body) {
    const json = await res.json().catch(() => null)
    throw new ApiError(res.status, json?.error?.code ?? 'UNKNOWN', json?.error?.message ?? 'Something went wrong. Try again.')
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let finished = false
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += value
    const blocks = buffer.split('\n\n')
    buffer = blocks.pop()!
    for (const block of blocks) {
      const event = block.match(/^event: (.+)$/m)?.[1]
      const data = block.match(/^data: (.+)$/m)?.[1]
      if (event === 'done') finished = true
      else if (event && data) on(event, JSON.parse(data))
    }
  }
  if (!finished) throw new ApiError(0, 'CUT_OFF', 'The connection dropped. Try again.')
}
