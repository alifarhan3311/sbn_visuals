/** The page's sections, in order, for navigation and links such as /#gallery. */
import { create } from 'zustand'
import { scrollToY } from './lenis'

export const useSequence = create<{ clips: string[]; active: string }>(() => ({ clips: [], active: 'hero' }))

const sections = () => [...document.querySelectorAll<HTMLElement>('[data-clip]')]

export function measureSequence() {
  const clips = sections().map((el) => el.id)
  if (clips.join() !== useSequence.getState().clips.join()) useSequence.setState({ clips })
  readActive()
}

/** The section that holds the upper middle of the screen. */
export function readActive() {
  const active = sections().findLast((el) => el.getBoundingClientRect().top <= window.innerHeight * 0.4)?.id ?? 'hero'
  if (active !== useSequence.getState().active) useSequence.setState({ active })
}

/** Scrolls to a section and moves keyboard focus there, as a normal in-page link would. */
export function goToClip(id: string) {
  const el = document.getElementById(id)
  if (!el) return
  scrollToY(el.getBoundingClientRect().top + window.scrollY)
  el.focus({ preventScroll: true })
  history.replaceState(history.state, '', `#${id}`)
}
