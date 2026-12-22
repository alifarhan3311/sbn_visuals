import { useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from 'react'
import { clock } from '@/lib/format'
import type { Annotation, ReviewComment } from '@/types/admin'
import type { Media } from '@/types/api'

export type Tool = Annotation['type']
export interface PlayerHandle { seek: (seconds: number) => void; pause: () => void; time: () => number }

const INK = '#ffb300'
const FRAME = 1 / 24

/** Marks are stored as 0-1 fractions of the frame, so they line up at any player size. */
function Mark({ mark, ratio }: { mark: Annotation; ratio: number }) {
  const pts = mark.points.map(([x, y]) => [x * ratio * 100, y * 100] as const)
  const [a, b] = [pts[0]!, pts.at(-1)!]
  const line = { fill: 'none', stroke: mark.color, strokeWidth: 3, vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  if (mark.type === 'rect') return <rect {...line} x={Math.min(a[0], b[0])} y={Math.min(a[1], b[1])} width={Math.abs(a[0] - b[0])} height={Math.abs(a[1] - b[1])} />
  if (mark.type === 'arrow') {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0])
    const head = [-0.45, 0.45].map((t) => `${b[0] - 5 * Math.cos(angle + t)},${b[1] - 5 * Math.sin(angle + t)}`)
    return <polyline {...line} points={`${a} ${b} ${head[0]} ${b} ${head[1]}`} />
  }
  return <polyline {...line} points={pts.map((p) => p.join(',')).join(' ')} />
}

interface Props {
  media: Media | null; title: string; comments: ReviewComment[]; activeId?: string; onPick: (c: ReviewComment) => void; onTime?: (seconds: number) => void
  tool?: Tool | null; draft?: Annotation | null; onDraft?: (a: Annotation | null) => void; handle: Ref<PlayerHandle>
}

/** Video with comment markers on the scrubber and an optional drawing layer over the paused frame. */
export function ReviewPlayer({ media, title, comments, activeId, onPick, onTime, tool, draft, onDraft, handle }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const drawing = useRef(false)
  const [state, setState] = useState({ time: 0, duration: media?.duration ?? 0, paused: true, muted: false, failed: false })
  const [size, setSize] = useState({ w: media?.width || 16, h: media?.height || 9 })
  // Signed links change on every fetch. Holding on to the first one keeps the video from restarting after a comment.
  const [src] = useState(media?.url)
  const ratio = size.w / size.h

  const sync = useCallback(() => {
    const v = video.current
    if (!v) return
    setState((s) => ({ ...s, time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : s.duration, paused: v.paused, muted: v.muted }))
    onTime?.(v.currentTime)
  }, [onTime])
  const seek = useCallback((seconds: number) => {
    const v = video.current
    if (!v) return
    v.pause()
    v.currentTime = Math.max(0, Math.min(seconds, v.duration || seconds))
  }, [])
  useImperativeHandle(handle, () => ({ seek, pause: () => video.current?.pause(), time: () => video.current?.currentTime ?? 0 }), [seek])
  const toggle = useCallback(() => { const v = video.current; if (v) void (v.paused ? v.play().catch(() => {}) : v.pause()) }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || target.closest('input:not([type=range]), textarea, select, dialog')) return
      if (e.key === ' ' && !target.closest('button, a')) { e.preventDefault(); toggle() }
      if (e.key === ',' || e.key === '.') seek((video.current?.currentTime ?? 0) + (e.key === ',' ? -FRAME : FRAME))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [seek, toggle])

  const at = (e: PointerEvent): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect()
    const fit = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 1e4) / 1e4
    return [fit((e.clientX - r.left) / r.width), fit((e.clientY - r.top) / r.height)]
  }
  const active = comments.find((c) => c._id === activeId)
  const shown = draft ?? (state.paused && active?.annotation && Math.abs(active.timecodeSeconds - state.time) < 0.3 ? active.annotation : null)
  const control = 'meta h-11 shrink-0 px-3 whitespace-nowrap hover:bg-line'

  if (!media || !src) return <div className="hatch meta grid aspect-video place-items-center border border-line text-muted">This video is not available</div>
  return (
    <div ref={box} className="flex flex-col border border-line bg-ink">
      <div className="grid flex-1 place-items-center">
        <div className="relative w-full" style={{ aspectRatio: ratio, maxWidth: `calc(66dvh * ${ratio})` }}>
          <video ref={video} src={src} poster={media.posterUrl} playsInline preload="metadata" aria-label={title} onClick={toggle} className="absolute inset-0 size-full"
            onTimeUpdate={sync} onSeeked={sync} onPlay={sync} onPause={sync} onVolumeChange={sync} onError={() => setState((s) => ({ ...s, failed: true }))}
            onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) setSize({ w: v.videoWidth, h: v.videoHeight }); if (active) seek(active.timecodeSeconds); sync() }} />
          {(shown || tool) && (
            <svg
              viewBox={`0 0 ${ratio * 100} 100`} preserveAspectRatio="none" role="img" aria-label={tool ? 'Draw on the frame' : 'Marked area'}
              className={`absolute inset-0 size-full ${tool ? 'cursor-crosshair touch-none' : 'pointer-events-none'}`}
              onPointerDown={(e) => { if (!tool) return; e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; video.current?.pause(); const p = at(e); onDraft?.({ type: tool, points: [p, p], color: INK }) }}
              onPointerMove={(e) => { if (!drawing.current || !draft) return; const p = at(e); onDraft?.({ ...draft, points: draft.type === 'freehand' ? (draft.points.length < 500 ? [...draft.points, p] : draft.points) : [draft.points[0]!, p] }) }}
              onPointerUp={() => { drawing.current = false; if (draft && draft.points.every(([x, y]) => Math.hypot(x - draft.points[0]![0], y - draft.points[0]![1]) < 0.01)) onDraft?.(null) }}
              onPointerCancel={() => { drawing.current = false }}
            >
              {shown && <Mark mark={shown} ratio={ratio} />}
            </svg>
          )}
          {state.failed && <p role="alert" className="absolute inset-0 grid place-items-center bg-ink p-4 text-center">The video did not load. Reload the page to try again.</p>}
        </div>
      </div>
      <div className="relative h-11 border-t border-line">
        <input type="range" aria-label="Position" aria-valuetext={clock(state.time)} min={0} max={state.duration || 1} step={FRAME} value={state.time} onChange={(e) => seek(Number(e.target.value))} className="absolute inset-x-2 bottom-0 h-7 w-[calc(100%-16px)] accent-paper" />
        <div className="pointer-events-none absolute inset-x-4 top-1 h-4">
          {state.duration > 0 && comments.map((c) => <button key={c._id} type="button" tabIndex={-1} aria-hidden title={`${c.timecodeDisplay} ${c.body}`} onClick={() => onPick(c)} style={{ left: `${Math.min(100, (c.timecodeSeconds / state.duration) * 100)}%` }} className={`pointer-events-auto absolute -ml-1.5 size-3 rounded-full border-2 border-ink ${c._id === activeId ? 'scale-150 bg-paper' : c.status === 'open' ? 'bg-warn' : 'bg-muted'}`} />)}
        </div>
      </div>
      <div className="flex items-center border-t border-line bg-panel">
        <button type="button" onClick={toggle} className={`${control} w-16`}>{state.paused ? 'Play' : 'Pause'}</button>
        <button type="button" aria-label="Back one frame" onClick={() => seek(state.time - FRAME)} className={control}>◄</button>
        <button type="button" aria-label="Forward one frame" onClick={() => seek(state.time + FRAME)} className={control}>►</button>
        <span className="meta flex-1 text-center whitespace-nowrap">{clock(state.time)} <span className="text-muted">/ {clock(state.duration)}</span></span>
        <button type="button" aria-pressed={!state.muted} onClick={() => { video.current!.muted = !video.current!.muted }} className={control}>{state.muted ? 'Sound off' : 'Sound on'}</button>
        <button type="button" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen ? box.current.requestFullscreen() : (video.current as any)?.webkitEnterFullscreen?.())} className={`${control} hidden sm:block`}>Full screen</button>
      </div>
    </div>
  )
}
