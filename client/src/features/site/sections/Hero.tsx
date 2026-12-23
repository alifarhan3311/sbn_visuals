import { useEffect, useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { GUTTER } from '@/components/ui/Section'
import { videoSources } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { isSlowConnection } from '@/hooks/useConnection'
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery'
import { useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { useIntent, type Intent } from '@/lib/intent'
import { usePlayback } from '@/lib/playback'

const ADAPTED: Record<Intent, { cta: string; notice: string }> = {
  vertical: { cta: 'Plan your reels', notice: 'Set up for reels and shorts.' },
  product: { cta: 'Plan your product shoot', notice: 'Set up for product work.' },
  wedding: { cta: 'Book your wedding', notice: 'Set up for weddings.' },
  corporate: { cta: 'Book corporate coverage', notice: 'Set up for corporate events.' },
  event: { cta: 'Book event coverage', notice: 'Set up for events.' },
  brand: { cta: 'Start a brand film', notice: 'Set up for brand films.' },
}

/** Full-screen pictures that turn like stories: tap a side, use the bars, or let them run. */
export function Hero({ onStart }: { onStart: () => void }) {
  const { data: settings } = useSettings()
  const reduced = useReducedMotion()
  const { paused, toggle } = usePlayback()
  const phone = useMediaQuery('(max-width: 640px)')
  const intent = useIntent((s) => (s.dismissed ? null : s.value))
  const reset = useIntent((s) => s.reset)
  const [open, setOpen] = useState(false)
  const [slide, setSlide] = useState(0)
  const slides = settings?.heroImages?.filter((m) => m.url) ?? []
  const reel = (phone && settings?.showreelVertical) || settings?.showreel
  const count = slides.length
  const still = paused || reduced
  const [far, setFar] = useState(0)
  const show = (n: number) => { const next = (n + count) % count; setSlide(next); setFar((f) => Math.max(f, next + 1)) }

  // The second picture waits until the page itself has loaded.
  useEffect(() => { const timer = setTimeout(() => setFar((f) => Math.max(f, 1)), 3000); return () => clearTimeout(timer) }, [])
  useEffect(() => {
    if (count < 2 || still || open) return
    const timer = setTimeout(() => show(slide + 1), 6000)
    return () => clearTimeout(timer)
  }, [slide, count, still, open])

  return (
    <section id="hero" data-clip tabIndex={-1} aria-label="SBN Visuals" className={`relative flex h-[calc(100svh-var(--tabs-h))] min-h-[440px] flex-col justify-end overflow-hidden bg-panel ${paused || open ? 'is-paused' : ''}`}>
      {slides.map((m, i) => (
        <img key={m._id} src={i === 0 || (i <= far && !reduced) || i === slide ? m.url : undefined} alt="" {...(i === 0 && { fetchpriority: 'high' })}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${i === slide ? `opacity-100 ${reduced ? '' : 'story-drift'}` : 'opacity-0'}`} />
      ))}
      {!count && reel && (still || isSlowConnection()
        ? <img src={reel.posterUrl} alt="" {...{ fetchpriority: 'high' }} className="absolute inset-0 size-full object-cover" />
        : <video key={reel._id} autoPlay muted loop playsInline preload="metadata" poster={reel.posterUrl} aria-hidden className="absolute inset-0 size-full object-cover">{videoSources(reel)}</video>)}
      <div aria-hidden className="absolute inset-0 bg-linear-to-t from-night/90 via-night/35 to-night/10" />
      {count > 1 && (
        <>
          <button type="button" aria-hidden tabIndex={-1} onClick={() => show(slide - 1)} className="absolute inset-y-0 left-0 w-1/3" />
          <button type="button" aria-hidden tabIndex={-1} onClick={() => show(slide + 1)} className="absolute inset-y-0 right-0 w-2/3" />
        </>
      )}

      <div className={`pointer-events-none relative w-full pb-[min(48px,4svh)] [&_a]:pointer-events-auto [&_button]:pointer-events-auto ${GUTTER}`}>
        <div className="mx-auto max-w-[1520px]">
          {intent && <p className="mb-4 text-base">{ADAPTED[intent].notice} <button type="button" onClick={reset} className="min-h-10 underline underline-offset-4">Show everything</button></p>}
          <h1 className="display text-[clamp(2.75rem,min(9.2vw,17svh),9.5rem)] leading-[0.95]">
            <span className="block">We shoot, </span><span className="block">cut and grade.</span>
          </h1>
          <p className="mt-[min(20px,2.5svh)] max-w-[40ch] text-lg leading-7 sm:text-xl">Weddings, corporate events, brand films and reels. Made in Karachi.</p>
          <div className="mt-[min(24px,3svh)] flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={onStart}>{intent ? ADAPTED[intent].cta : 'Book a shoot'}</Button>
            <button type="button" disabled={!settings?.showreel} onClick={() => { setOpen(true); track('reel_play') }} className={buttonClass('solid')}><Icon name="play" />Watch showreel</button>
          </div>
          <div className="mt-[min(24px,2svh)] flex min-h-11 items-center gap-4">
            {count > 1 && (
              <div role="group" aria-label="Pictures" className="flex max-w-md flex-1 gap-1.5">
                {slides.map((m, i) => (
                  <button key={m._id} type="button" aria-label={`Picture ${i + 1} of ${count}`} aria-current={i === slide} onClick={() => show(i)} className="flex h-11 flex-1 items-center">
                    <span className="h-1 w-full overflow-hidden rounded-full bg-snow/40">
                      {i <= slide && <span key={`${slide}`} className={`block h-full origin-left bg-snow ${i === slide && !reduced ? 'story-fill' : ''}`} />}
                    </span>
                  </button>
                ))}
              </div>
            )}
            {!reduced && <button type="button" onClick={toggle} aria-label={paused ? 'Play moving pictures and videos' : 'Pause moving pictures and videos'} className="grid size-11 place-items-center rounded-full bg-night/60 hover:bg-night"><Icon name={paused ? 'play' : 'pause'} /></button>}
            {(slides[0] ?? reel)?.url?.startsWith('/demo/') && <p className="text-sm">Demo pictures</p>}
          </div>
        </div>
      </div>
      {open && (
        <Dialog label="Showreel" onClose={() => setOpen(false)} className="w-[min(1400px,96vw)]">
          <div className="flex items-center justify-between pl-5"><p className="font-semibold">Showreel</p><CloseButton onClose={() => setOpen(false)} /></div>
          <Player media={settings?.showreel} title="SBN Visuals showreel" autoPlay className="max-h-[80dvh]" />
        </Dialog>
      )}
    </section>
  )
}
