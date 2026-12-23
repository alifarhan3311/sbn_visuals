import { create } from 'zustand'
import { source, storage } from './analytics'

/**
 * What the visitor seems to be here for. Changes the hero reel and call to action, once per
 * visit at most, and the visitor can switch it back.
 */
export type Intent = 'vertical' | 'product' | 'wedding' | 'corporate' | 'event' | 'brand'
const RULES: [Intent, RegExp][] = [
  ['vertical', /reel|vertical|tiktok|instagram|shorts|social/i], ['product', /product|ecom|catalog|daraz|amazon/i],
  ['wedding', /wedding|shaadi|nikah|mehndi|mehendi|baraat|barat|walima|bride|bridal/i], ['corporate', /corporate|conference|seminar|summit|convention/i],
  ['event', /event|concert/i], ['brand', /brand|commercial|tvc|\bad\b|campaign/i],
]
export const readIntent = (text: string): Intent | null => RULES.find(([, rule]) => rule.test(text))?.[0] ?? null

const KEY = 'sbn_intent'
const cookie = () => (document.cookie.match(/(?:^|; )sbn_intent=(\w+)/)?.[1] as Intent | undefined) ?? null
const save = (value: Intent | '') => { document.cookie = `${KEY}=${value}; path=/; max-age=${value ? 60 * 60 * 24 * 30 : 0}; samesite=lax` }

interface IntentState { value: Intent | null; dismissed: boolean; suggest: (value: Intent | null) => void; reset: () => void }

const first = readIntent([source.utmCampaign, source.utmSource, source.utmMedium, source.landingPath].join(' ')) ?? cookie()
export const useIntent = create<IntentState>((set, get) => ({
  value: first,
  dismissed: storage.get('sbn:intent-off', 'session') === '1',
  suggest: (value) => {
    if (!value) return
    save(value)
    // The page has already adapted once this visit; remember it for the next one instead.
    if (!get().value && !storage.get('sbn:swapped', 'session')) { storage.set('sbn:swapped', '1', 'session'); set({ value }) }
  },
  reset: () => { storage.set('sbn:intent-off', '1', 'session'); save(''); set({ dismissed: true }) },
}))
/** Known before the page is drawn, so section order can follow it without anything jumping. */
export const intentOnArrival = first
if (first) { save(first); storage.set('sbn:swapped', '1', 'session') }

export const intent = { current: () => { const s = useIntent.getState(); return s.dismissed ? null : s.value } }
