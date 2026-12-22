import { useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { isSlowConnection } from '@/hooks/useConnection'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import type { Media } from '@/types/api'

/** Drawn when a clip has no footage, as a real editor would. */
export const MediaOffline = ({ className = '', label = 'MEDIA OFFLINE' }: { className?: string; label?: string }) => (
  <div className={`hatch meta grid place-items-center border border-line text-muted ${className}`}>{label}</div>
)

export const Brackets = ({ className = 'inset-0' }: { className?: string }) => (
  <div aria-hidden className={`pointer-events-none absolute ${className}`}>
    {['top-0 left-0 border-t border-l', 'top-0 right-0 border-t border-r', 'bottom-0 left-0 border-b border-l', 'right-0 bottom-0 border-r border-b'].map((c) => (
      <span key={c} className={`absolute size-5 border-paper/80 ${c}`} />
    ))}
  </div>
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

/** Still or clip that fills its box. Clips play on hover and stay on the poster otherwise. */
export function Thumb({ media, className = '', style, eager, children }: { media?: Media; className?: string; style?: CSSProperties; eager?: boolean; children?: ReactNode }) {
  const video = useRef<HTMLVideoElement | null>(null)
  const [live, setLive] = useState(false)
  const reduced = useReducedMotion()
  if (!media?.url) return <MediaOffline className={className} />
  const isVideo = media.resourceType === 'video'
  const canPlay = isVideo && !reduced && !isSlowConnection()
  return (
    <div
      className={`relative overflow-hidden bg-panel ${className}`}
      style={style}
      onPointerEnter={(e) => { if (canPlay && e.pointerType === 'mouse') { setLive(true); void video.current?.play().catch(() => {}) } }}
      onPointerLeave={() => { setLive(false); video.current?.pause() }}
    >
      <img
        src={isVideo ? media.posterUrl : media.url} alt={media.alt ?? ''} width={media.width} height={media.height}
        loading={eager ? 'eager' : 'lazy'} decoding="async" className="absolute inset-0 size-full object-cover"
      />
      {isVideo && live && (
        <video ref={(el) => { video.current = el; void el?.play().catch(() => {}) }} muted loop playsInline preload="metadata" poster={media.posterUrl} aria-hidden className="absolute inset-0 size-full object-cover">
          {sources(media)}
        </video>
      )}
      {children}
    </div>
  )
}
