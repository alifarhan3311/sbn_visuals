import { api } from './api'

type EventName =
  | 'page_view' | 'reel_play' | 'work_open' | 'whatsapp_click' | 'deck_download' | 'form_submit' | 'brief_started' | 'brief_completed'
  | 'ai_search' | 'addon_viewed' | 'addon_accepted'

/** Storage can be blocked (private mode, strict settings); the site must not care. */
export const storage = {
  get(key: string, area: 'local' | 'session' = 'local'): string | null {
    try { return (area === 'local' ? localStorage : sessionStorage).getItem(key) } catch { return null }
  },
  set(key: string, value: string, area: 'local' | 'session' = 'local') {
    try { (area === 'local' ? localStorage : sessionStorage).setItem(key, value) } catch { /* not remembered, that is fine */ }
  },
}

/** Random, first-party, tied to nothing. Lets a lead show "came back on 3 different days". */
export const sessionId: string = (() => {
  const saved = storage.get('sbn:sid')
  if (saved) return saved
  const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')
  storage.set('sbn:sid', id)
  return id
})()

export function track(name: EventName, data: { projectId?: string; serviceSlug?: string; meta?: Record<string, string | number | boolean> } = {}) {
  const body = JSON.stringify({ name, path: location.pathname, sessionId, ...data })
  if (!navigator.sendBeacon?.(`${api.base}/public/events`, body)) {
    fetch(`${api.base}/public/events`, { method: 'POST', body, keepalive: true }).catch(() => {})
  }
}

export interface Source { utmSource?: string; utmMedium?: string; utmCampaign?: string; referrer?: string; landingPath?: string }

/** Where this visit started, captured once so it survives navigation. */
export const source: Source = (() => {
  const saved = storage.get('sbn:source', 'session')
  if (saved) return JSON.parse(saved) as Source
  const q = new URLSearchParams(location.search)
  const external = document.referrer && !document.referrer.startsWith(location.origin) ? document.referrer.slice(0, 500) : undefined
  const cut = (v: string | null) => v?.slice(0, 120) || undefined
  const value = { utmSource: cut(q.get('utm_source')), utmMedium: cut(q.get('utm_medium')), utmCampaign: cut(q.get('utm_campaign')), referrer: external, landingPath: location.pathname.slice(0, 300) }
  storage.set('sbn:source', JSON.stringify(value), 'session')
  return value
})()
