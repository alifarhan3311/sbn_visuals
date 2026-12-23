import { useEffect, useRef, useState } from 'react'
import { isSlowConnection } from '@/hooks/useConnection'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { clock, timecode } from '@/lib/format'
import type { Media } from '@/types/api'
import { MediaOffline, videoSources } from './Frame'

/** Player with the site's own controls: play, scrub, timecode, mute, fullscreen. */
export function Player({ media, title, autoPlay = false, className = '' }: { media?: Media; title: string; autoPlay?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const reduced = useReducedMotion()
  const starts = autoPlay && !reduced && !isSlowConnection()
  const [state, setState] = useState({ time: 0, duration: media?.duration ?? 0, paused: true, muted: true })

  useEffect(() => {
    if (starts) void video.current?.play().catch(() => {})
  }, [starts])

  if (!media?.url) return <MediaOffline className={`aspect-video ${className}`} />
  const v = () => video.current!
  const sync = () => setState({ time: v().currentTime, duration: v().duration || media.duration || 0, paused: v().paused, muted: v().muted })
  const toggle = () => void (v().paused ? v().play().catch(() => {}) : v().pause())
  const fullscreen = () => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())
  const control = 'meta h-12 shrink-0 px-4 whitespace-nowrap hover:bg-line'

  return (
    <div
      ref={box}
      className={`flex flex-col bg-ink ${className}`}
      onKeyDown={(e) => {
        if (e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); fullscreen() }
        if (e.key.toLowerCase() === 'm') { e.stopPropagation(); v().muted = !v().muted }
        if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); toggle() }
      }}
    >
      <video
        ref={video} data-fullscreen muted playsInline preload="metadata" poster={media.posterUrl} aria-label={title} onClick={toggle}
        onTimeUpdate={sync} onPlay={sync} onPause={sync} onVolumeChange={sync} onLoadedMetadata={sync}
        className="min-h-0 w-full flex-1 object-contain"
      >
        {videoSources(media)}
      </video>
      <div className="flex items-center border-t border-line bg-panel">
        <button type="button" onClick={toggle} className={`${control} w-24 whitespace-nowrap`}>{state.paused ? 'Play' : 'Pause'}</button>
        <input
          type="range" aria-label="Position" aria-valuetext={timecode(state.time)} min={0} max={state.duration || 1} step={1 / 24} value={state.time}
          onChange={(e) => { v().currentTime = Number(e.target.value); sync() }} className="h-10 min-w-0 flex-1 accent-paper"
        />
        <span className="meta hidden px-3 text-muted sm:block">{clock(state.time).slice(3)} / {clock(state.duration).slice(3)}</span>
        <button type="button" aria-pressed={!state.muted} onClick={() => { v().muted = !v().muted }} className={control}>{state.muted ? 'Sound off' : 'Sound on'}</button>
        <button type="button" onClick={fullscreen} className={control} title="F">Full screen</button>
      </div>
    </div>
  )
}
