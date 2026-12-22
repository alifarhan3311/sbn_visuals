/**
 * The page as a timeline. Clips are page sections, measured once per layout change;
 * everything that moves with scroll reads its position from here.
 */
import { create } from 'zustand'
import { scrollToY } from './lenis'

export const FPS = 24
/** Fictional running time of the whole page. */
export const SEQUENCE_SECONDS = 120

export type AspectRatio = '16:9' | '9:16' | '1:1'

export interface Clip {
  id: string
  label: string
  /** Share of the page, 0-1. Because the playhead sits at scroll progress, these line up with it exactly. */
  start: number
  end: number
}

interface SequenceState {
  clips: Clip[]
  maxScroll: number
  aspect: AspectRatio
  markers: number[]
  setAspect: (aspect: AspectRatio) => void
  setMarkers: (markers: number[]) => void
}

export const useSequence = create<SequenceState>((set) => ({
  clips: [],
  maxScroll: 1,
  aspect: '16:9',
  markers: [],
  setAspect: (aspect) => set({ aspect }),
  setMarkers: (markers) => set({ markers }),
}))

const sections = () => [...document.querySelectorAll<HTMLElement>('[data-clip]')]

export function measureSequence() {
  const total = document.documentElement.scrollHeight
  const clips = sections().map((el) => {
    const top = el.getBoundingClientRect().top + window.scrollY
    return { id: el.id, label: el.dataset.clip!, start: top / total, end: (top + el.offsetHeight) / total }
  })
  useSequence.setState({ clips, maxScroll: Math.max(1, total - window.innerHeight) })
}

export const readProgress = () => Math.min(1, Math.max(0, window.scrollY / useSequence.getState().maxScroll))

export const clipAt = (progress: number) => {
  const { clips } = useSequence.getState()
  return clips.find((c) => progress < c.end) ?? clips.at(-1)
}

/** Scrolls to a clip and moves keyboard focus there, as a normal in-page link would. */
export function goToClip(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  scrollToY(el.getBoundingClientRect().top + window.scrollY)
  el.focus({ preventScroll: true })
  history.replaceState(history.state, '', `#${id}`)
}
