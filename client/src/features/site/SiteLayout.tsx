import type { ReactNode } from 'react'
import { MotionProvider } from '@/app/MotionProvider'
import { Hud } from '@/components/hud/Hud'
import { PlayheadCursor } from '@/components/hud/PlayheadCursor'
import { TimelineBar } from '@/components/timeline/TimelineBar'
import { useFinePointer, useReducedMotion } from '@/hooks/useMediaQuery'

export function SiteLayout({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const finePointer = useFinePointer()
  const showBaseline = new URLSearchParams(window.location.search).has('grid')

  return (
    <MotionProvider>
      <a href="#work" className="meta fixed top-2 left-2 z-100 -translate-y-20 bg-paper px-4 py-2 text-ink focus:translate-y-0">Skip to work</a>
      <div aria-hidden className="hairline-grid" />
      <Hud />
      <main className="relative z-2">{children}</main>
      <TimelineBar />
      <div aria-hidden className="grain" />
      {showBaseline && <div aria-hidden className="baseline-grid" />}
      {finePointer && !reduced && <PlayheadCursor />}
    </MotionProvider>
  )
}
