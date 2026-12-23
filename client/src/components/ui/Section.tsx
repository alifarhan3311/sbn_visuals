import type { ReactNode } from 'react'
import { Lines } from './Reveal'

export const GUTTER = 'px-4 sm:px-6 lg:px-8'
export const WIDE = 'mx-auto max-w-[1720px]'

/** One part of the page: a dashed rule, its number, its name. `bleed` runs edge to edge under the header. */
export function Section({ id, title, intro, aside, bleed, children }: { id: string; title: string; intro?: ReactNode; aside?: ReactNode; bleed?: ReactNode; children?: ReactNode }) {
  return (
    <section id={id} data-clip tabIndex={-1} aria-labelledby={`${id}-title`} className="pt-16 pb-12 lg:pb-20">
      <div className={GUTTER}>
        <header className={`${WIDE} mb-10 grid gap-x-6 gap-y-6 border-t border-dashed border-line pt-8 lg:mb-16 lg:grid-cols-[auto_1fr_auto]`}>
          <span aria-hidden className="part text-lg text-muted lg:pt-2" />
          <div>
            <div id={`${id}-title`}><Lines lines={[title]} className="text-[clamp(3.5rem,8.5vw,9rem)]" /></div>
            {intro && <p className="rise mt-2 max-w-[52ch] text-muted">{intro}</p>}
          </div>
          {aside && <div className="rise self-end">{aside}</div>}
        </header>
      </div>
      {bleed}
      {children && <div className={GUTTER}><div className={WIDE}>{children}</div></div>}
    </section>
  )
}
