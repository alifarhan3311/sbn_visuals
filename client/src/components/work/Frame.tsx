import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { isSlowConnection } from '@/hooks/useConnection'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { usePlayback } from '@/lib/playback'
import type { Media } from '@/types/api'

/** Drawn when an entry has no picture or film. */
export const MediaOffline = ({ className = '', label = 'Not available yet' }: { className?: string; label?: string }) => (
  <div className={`hatch meta grid place-items-center border border-line text-muted ${className}`}>{label}</div>
)

const sources = (media: Media) => {
  const webm = media.variants.find((v) => v.label === 'webm')
  return (
    <>
      {webm && <source src={webm.url} type="video/webm" />}
      <source src={media.url} type="video/mp4" />
    </>
  )
}
export { sources as videoSources }

/** True while most of the element is on screen. */
export function useOnScreen<T extends Element>(watch: boolean, threshold = 0.6) {
  const ref = useRef<T>(null)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!watch || !ref.current) return setOn(false)
    const observer = new IntersectionObserver(([entry]) => setOn(entry!.isIntersecting), { threshold })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [watch, threshold])
  return [ref, on] as const
}

/** Still or clip that fills its box. Clips play on hover, or with `auto` whenever they are on screen. */
export function Thumb({ media, className = '', style, eager, auto = false, children }: { media?: Media; className?: string; style?: CSSProperties; eager?: boolean; auto?: boolean; children?: ReactNode }) {
  const reduced = useReducedMotion()
  const paused = usePlayback((s) => s.paused)
  const [hover, setHover] = useState(false)
  const isVideo = media?.resourceType === 'video'
  const canPlay = isVideo && !reduced && !isSlowConnection()
  const [box, seen] = useOnScreen<HTMLDivElement>(auto && canPlay && !paused)
  if (!media?.url) return <MediaOffline className={className} />
  return (
    <div
      ref={box} className={`relative overflow-hidden bg-panel ${className}`} style={style}
      onPointerEnter={(e) => { if (canPlay && e.pointerType === 'mouse') setHover(true) }} onPointerLeave={() => setHover(false)}
    >
      <img
        src={isVideo ? media.posterUrl : media.url} alt={media.alt ?? ''} width={media.width} height={media.height}
        loading={eager ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 size-full object-cover"
      />
      {canPlay && (seen || hover) && (
        <video ref={(el) => void el?.play().catch(() => {})} muted loop playsInline preload="metadata" poster={media.posterUrl} aria-hidden className="absolute inset-0 size-full object-cover">
          {sources(media)}
        </video>
      )}
      {children}
    </div>
  )
}
