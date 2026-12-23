import { useState } from 'react'
import type { Media } from '@/types/api'

/** Before/after grade. A real range input sits on top, so it drags, taps and takes arrow keys. */
export function GradeSlider({ before, after }: { before: Media; after: Media }) {
  const [split, setSplit] = useState(50)
  return (
    <figure>
      <div className="relative aspect-video overflow-hidden rounded-[28px] bg-panel focus-within:outline-2 focus-within:outline-offset-3 focus-within:outline-safelight">
        <img src={after.url} alt={after.alt ?? 'Graded frame'} loading="lazy" className="absolute inset-0 size-full object-cover" />
        <img src={before.url} alt={before.alt ?? 'Ungraded frame'} loading="lazy" className="absolute inset-0 size-full object-cover" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-paper" style={{ left: `${split}%` }}>
          <span className="meta absolute top-1/2 left-1/2 -translate-1/2 bg-paper px-2 py-1 text-ink">◄►</span>
        </div>
        <span aria-hidden className="meta absolute top-3 left-3 bg-ink/80 px-2 py-1">Before</span>
        <span aria-hidden className="meta absolute top-3 right-3 bg-ink/80 px-2 py-1">After</span>
        <input
          type="range" min={0} max={100} value={split} onChange={(e) => setSplit(Number(e.target.value))}
          aria-label="Compare before and after grade" aria-valuetext={`${split}% ungraded`} className="absolute inset-0 size-full cursor-ew-resize opacity-0"
        />
      </div>
    </figure>
  )
}
