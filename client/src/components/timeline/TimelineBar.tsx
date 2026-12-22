import { useRef, useState } from 'react'
import { useFrame } from '@/hooks/useFrame'
import { clipAt, goToClip, readProgress, useSequence } from '@/lib/sequence'
import { scrollToY } from '@/lib/lenis'

/** Bottom timeline. Clips are links to sections, so it doubles as the site navigation. */
export function TimelineBar() {
  const { clips, markers, maxScroll } = useSequence()
  const [active, setActive] = useState<string>()
  const playhead = useRef<HTMLDivElement>(null)
  const last = useRef(-1)

  useFrame(() => {
    const progress = readProgress()
    if (progress === last.current) return
    last.current = progress
    if (playhead.current) playhead.current.style.transform = `translateX(${progress * 100}%)`
    setActive(clipAt(progress)?.id)
  })

  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 h-[var(--timeline-h)] border-t border-line bg-panel px-3 sm:px-6">
      <div className="relative h-full">
        <div aria-hidden className="absolute inset-x-0 top-0 h-2 bg-[repeating-linear-gradient(to_right,var(--line)_0_1px,transparent_1px_24px)]" />
        <ul className="absolute inset-x-0 top-3 bottom-2 flex">
          {clips.map((clip) => (
            <li key={clip.id} className="min-w-0 pr-0.5" style={{ width: `${(clip.end - clip.start) * 100}%` }}>
              <a
                href={`#${clip.id}`}
                aria-label={clip.label}
                aria-current={active === clip.id ? 'location' : undefined}
                onClick={(e) => { e.preventDefault(); goToClip(clip.id) }}
                className="meta flex h-full items-end overflow-hidden border border-line bg-ink px-1.5 pb-1 whitespace-nowrap text-muted hover:text-paper aria-[current]:border-muted aria-[current]:bg-line aria-[current]:text-paper sm:px-2"
              >
                <span className="sm:hidden">{clip.label.split('_')[0]}</span>
                <span className="hidden sm:inline">{clip.label}</span>
              </a>
            </li>
          ))}
        </ul>
        {markers.map((marker) => (
          <button
            key={marker}
            type="button"
            aria-label={`Go to marker at ${Math.round(marker * 100)}%`}
            onClick={() => scrollToY(marker * maxScroll)}
            className="absolute top-0 -ml-2 h-3 w-4 bg-scope [clip-path:polygon(0_0,100%_0,50%_100%)]"
            style={{ left: `${marker * 100}%` }}
          />
        ))}
        <div ref={playhead} aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-0 w-px bg-safelight" />
          <div className="absolute top-0 -left-[5px] h-2.5 w-[11px] bg-safelight [clip-path:polygon(0_0,100%_0,100%_50%,50%_100%,0_50%)]" />
        </div>
      </div>
    </nav>
  )
}
