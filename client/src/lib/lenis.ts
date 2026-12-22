import Lenis from 'lenis'
import { gsap, ScrollTrigger } from './gsap'

let lenis: Lenis | null = null

/** Smooth scroll, driven by GSAP's ticker so the whole site shares one rAF loop. Returns a stop function. */
export function startLenis(): () => void {
  const instance = new Lenis({ autoRaf: false, lerp: 0.12 })
  const raf = (seconds: number) => instance.raf(seconds * 1000)
  instance.on('scroll', ScrollTrigger.update)
  gsap.ticker.add(raf)
  gsap.ticker.lagSmoothing(0)
  lenis = instance
  return () => {
    gsap.ticker.remove(raf)
    instance.destroy()
    lenis = null
  }
}

/** Scrolls to a page position; cuts there instantly when smooth scroll is off. */
export function scrollToY(y: number, { immediate = false } = {}) {
  if (lenis) lenis.scrollTo(y, { immediate, force: true })
  else window.scrollTo(0, y)
}

/** Freezes the page behind an overlay. */
export function lockScroll(): () => void {
  lenis?.stop()
  const { overflow, paddingRight } = document.documentElement.style
  const gutter = window.innerWidth - document.documentElement.clientWidth
  document.documentElement.style.overflow = 'hidden'
  document.documentElement.style.paddingRight = `${gutter}px`
  return () => {
    document.documentElement.style.overflow = overflow
    document.documentElement.style.paddingRight = paddingRight
    lenis?.start()
  }
}
