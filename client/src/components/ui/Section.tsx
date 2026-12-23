import type { ReactNode } from 'react'
import { Lines } from './Reveal'

export const GUTTER = 'px-4 sm:px-6 lg:px-10'

/** One section of the page. `field` is the colour it sits on. */
export function Section({ id, title, intro, aside, field = '', children }: {
  id: string; title: string; intro?: ReactNode; aside?: ReactNode; field?: '' | 'on-paper' | 'on-pink' | 'on-orange'; children: ReactNode
}) {
  return (
    <section id={id} data-clip tabIndex={-1} aria-labelledby={`${id}-title`} className={`${field} ${GUTTER} py-20 lg:py-28`}>
      <div className="mx-auto max-w-[1520px]">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-x-10 gap-y-6 lg:mb-12">
          <div>
            <div id={`${id}-title`}><Lines lines={[title]} className="text-[clamp(2.5rem,7vw,6rem)]" /></div>
            {intro && <p className="mt-4 max-w-[48ch] text-lg leading-7 text-muted">{intro}</p>}
          </div>
          {aside}
        </header>
        {children}
      </div>
    </section>
  )
}
