import { useEffect, useRef } from 'react'
import { gsap } from '@/lib/gsap'

/** Runs on the site's single rAF loop. */
export function useFrame(callback: (seconds: number, deltaMs: number) => void, active = true) {
  const latest = useRef(callback)
  latest.current = callback
  useEffect(() => {
    if (!active) return
    const tick = (time: number, delta: number) => latest.current(time, delta)
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [active])
}
