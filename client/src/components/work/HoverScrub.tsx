import { useRef, type RefObject } from 'react'
import { useFrame } from '@/hooks/useFrame'
import type { Media } from '@/types/api'

const WIDTH = 360

/**
 * The signature interaction. One floating preview follows the cursor over the bin; the
 * cursor's position across the row picks the frame. Rows report pointer data into a ref and
 * the shared frame loop does all writes, so there is no layout work per mouse event.
 */
export interface ScrubTarget { media: Media; x: number; y: number; ratio: number }

export function HoverScrub({ target }: { target: RefObject<ScrubTarget | null> }) {
  const box = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement | null>(null)
  const image = useRef<HTMLImageElement | null>(null)
  const shown = useRef<Media | null>(null)
  const pos = useRef({ x: 0, y: 0 })

  useFrame(() => {
    const t = target.current
    const el = box.current
    const v = video.current
    if (!el || !v || !image.current) return
    if (!t) {
      if (shown.current) { el.style.visibility = 'hidden'; shown.current = null }
      return
    }
    if (shown.current !== t.media) {
      const portrait = (t.media.height ?? 9) > (t.media.width ?? 16)
      el.style.width = `${portrait ? WIDTH * 0.5 : WIDTH}px`
      el.style.aspectRatio = `${t.media.width ?? 16} / ${t.media.height ?? 9}`
      image.current.src = (t.media.resourceType === 'video' ? t.media.posterUrl : t.media.url) ?? ''
      if (t.media.resourceType === 'video' && t.media.url) v.src = t.media.url
      else v.removeAttribute('src')
      if (!shown.current) pos.current = { x: t.x, y: t.y }
      shown.current = t.media
      el.style.visibility = 'visible'
    }
    pos.current.x += (t.x - pos.current.x) * 0.2
    pos.current.y += (t.y - pos.current.y) * 0.2
    const left = pos.current.x > window.innerWidth - WIDTH - 48 ? pos.current.x - WIDTH - 24 : pos.current.x + 24
    el.style.transform = `translate(${left}px, ${pos.current.y}px) translateY(-50%)`
    // Skip while a seek is pending, otherwise requests pile up and the frame lags behind the hand.
    if (v.readyState >= 1 && !v.seeking) {
      const time = t.ratio * Math.max(0, v.duration - 0.05)
      if (Math.abs(v.currentTime - time) > 1 / 48) v.currentTime = time
    }
  })

  return (
    <div ref={box} aria-hidden style={{ visibility: 'hidden' }} className="pointer-events-none fixed top-0 left-0 z-30 border border-muted/50 bg-panel">
      <img ref={image} alt="" className="absolute inset-0 size-full object-cover" />
      <video ref={video} muted playsInline preload="metadata" className="absolute inset-0 size-full object-cover" />
    </div>
  )
}
