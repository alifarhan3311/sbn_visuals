const BASE: string = import.meta.env.VITE_API_URL || '/api'

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: { path: string; message: string }[]) {
    super(message)
  }
}

let refreshing: Promise<boolean> | null = null
/** Several requests can expire together; they share one refresh. */
const refresh = () => (refreshing ??= fetch(`${BASE}/auth/refresh`, { method: 'POST', credentials: 'include' }).then((r) => r.ok, () => false).finally(() => { refreshing = null }))

async function send(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  try {
    return await fetch(`${BASE}${path}`, {
      method, signal, credentials: 'include',
      ...(body instanceof FormData ? { body } : body !== undefined ? { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {}),
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection and try again.')
  }
}

export async function request<T>(method: string, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let res = await send(method, path, body, signal)
  if (res.status === 401 && path.startsWith('/admin') && (await refresh())) res = await send(method, path, body, signal)
  if (res.status === 204) return undefined as T
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.ok) {
    throw new ApiError(res.status, json?.error?.code ?? 'UNKNOWN', json?.error?.message ?? 'Something went wrong. Try again.', json?.error?.details)
  }
  return json.data as T
}

export const api = {
  base: BASE,
  get: <T>(path: string, signal?: AbortSignal) => request<T>('GET', path, undefined, signal),
  post: <T>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  delete: <T>(path: string) => request<T>('DELETE', path),
}

/** Builds `?a=1&b=2`, dropping empty values. */
export function query(params: Record<string, string | number | boolean | undefined | null>) {
  const entries = Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : ''
}
