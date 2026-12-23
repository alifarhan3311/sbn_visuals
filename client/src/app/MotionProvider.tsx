import { useEffect, type ReactNode } from 'react'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { ScrollTrigger } from '@/lib/gsap'
import { startLenis } from '@/lib/lenis'
import { measureSequence, readActive } from '@/lib/sequence'

/** Owns smooth scroll and layout measurement for the public site. Reacts live to the OS motion setting. */
export function MotionProvider({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()

  useEffect(() => {
    document.documentElement.dataset.motion = reduced ? 'reduced' : 'full'
    if (reduced) return
    return startLenis()
  }, [reduced])

  useEffect(() => {
    let height = 0
    const observer = new ResizeObserver(() => {
      measureSequence()
      // Images and data arriving late move every trigger below them.
      const next = document.documentElement.scrollHeight
      if (Math.abs(next - height) > 1) ScrollTrigger.refresh()
      height = document.documentElement.scrollHeight
      measureSequence()
    })
    observer.observe(document.body)
    window.addEventListener('resize', measureSequence)
    window.addEventListener('scroll', readActive, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measureSequence)
      window.removeEventListener('scroll', readActive)
    }
  }, [])

  return children
}
