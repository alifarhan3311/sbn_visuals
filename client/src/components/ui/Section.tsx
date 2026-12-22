import type { ReactNode } from 'react'
import { Lines } from './Reveal'

/** One clip on the timeline: a mono label, a clip title, then content. */
export function Section({ id, label, title, intro, aside, children, className = '' }: {
  id: string; label: string; title: string[]; intro?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string
}) {
  return (
    <section id={id} data-clip={label} tabIndex={-1} aria-labelledby={`${id}-title`} className={`border-t border-line px-4 pt-24 pb-24 sm:px-6 lg:px-12 lg:pt-32 ${className}`}>
      <header className="mb-12 grid gap-8 lg:mb-16 lg:grid-cols-[1fr_auto] lg:items-end">
        <div>
          <p className="meta mb-6 text-muted">{label}</p>
          <div id={`${id}-title`}><Lines lines={title} className="text-[clamp(3rem,9vw,8rem)]" /></div>
          {intro && <p className="mt-6 max-w-[54ch] text-lg leading-7 text-muted">{intro}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  )
}
