import type { ReactNode } from 'react'
import { MotionProvider } from '@/app/MotionProvider'
import { Nav } from './Nav'

export function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <div className="site pb-[var(--tabs-h)]">
        <a href="#work" className="fixed top-2 left-2 z-100 -translate-y-24 rounded-full bg-snow px-5 py-3 text-night focus:translate-y-0">Skip to work</a>
        <Nav />
        <main>{children}</main>
      </div>
    </MotionProvider>
  )
}
