import { useRef } from 'react'
import { Link } from 'react-router'
import { useFrame } from '@/hooks/useFrame'
import { timecode } from '@/lib/format'
import { FPS, readProgress, SEQUENCE_SECONDS, useSequence, type AspectRatio } from '@/lib/sequence'

const RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1']

export function Hud() {
  const { aspect, setAspect } = useSequence()
  const tc = useRef<HTMLSpanElement>(null)
  const fps = useRef<HTMLSpanElement>(null)
  const shown = useRef('')
  const meter = useRef({ frames: 0, elapsed: 0 })

  useFrame((_time, delta) => {
    const next = timecode(readProgress() * SEQUENCE_SECONDS, FPS)
    if (tc.current && next !== shown.current) tc.current.textContent = shown.current = next
    const m = meter.current
    m.frames++
    m.elapsed += delta
    if (m.elapsed >= 1000) {
      if (fps.current) fps.current.textContent = String(Math.round((m.frames * 1000) / m.elapsed)).padStart(2, '0')
      m.frames = m.elapsed = 0
    }
  })

  return (
    <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--hud-h)] items-center justify-between gap-3 border-b border-line bg-ink px-3 sm:px-6">
      <Link to="/" className="meta font-bold tracking-tight">SBN<span className="text-muted">/CUT</span></Link>
      <div className="flex items-center gap-3 sm:gap-6">
        <span className="meta hidden text-muted lg:inline" aria-hidden><span ref={fps}>--</span> FPS</span>
        <span className="meta hidden border border-line px-2 py-0.5 text-muted lg:inline" aria-hidden>4K · 24fps</span>
        <div role="group" aria-label="Frame aspect ratio" className="flex border border-line">
          {RATIOS.map((ratio) => (
            <button
              key={ratio}
              type="button"
              aria-pressed={aspect === ratio}
              aria-label={`Show frames in ${ratio}`}
              onClick={() => setAspect(ratio)}
              className="meta h-8 px-2 text-muted hover:text-paper aria-pressed:bg-paper aria-pressed:text-ink sm:px-3"
            >
              {ratio}
            </button>
          ))}
        </div>
        <span className="meta flex items-center gap-2" aria-hidden>
          <span className="rec-dot size-2 rounded-full bg-safelight" />
          <span className="hidden sm:inline">REC</span>
          <span ref={tc}>00:00:00:00</span>
        </span>
      </div>
    </header>
  )
}
