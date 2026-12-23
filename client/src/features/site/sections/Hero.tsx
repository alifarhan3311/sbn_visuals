import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { PauseButton } from '@/components/ui/PauseButton'
import { GUTTER, WIDE } from '@/components/ui/Section'
import { Thumb, videoSources } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { isSlowConnection } from '@/hooks/useConnection'
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery'
import { useSettings } from '@/hooks/useSite'
import { gsap, useGSAP } from '@/lib/gsap'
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

/** Full-screen pictures over a timeline: tap a side, click the timeline, or let the playhead run. */
export function Hero({ onStart }: { onStart: () => void }) {
  const { data: settings } = useSettings()
  const reduced = useReducedMotion()
  const paused = usePlayback((s) => s.paused)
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
    <section id="hero" data-clip tabIndex={-1} aria-label="SBN Visuals" className={`relative flex h-svh min-h-[440px] flex-col justify-end overflow-hidden bg-panel ${paused || open ? 'is-paused' : ''}`}>
      {slides.map((m, i) => (
        <img key={m._id} src={i === 0 || (i <= far && !reduced) || i === slide ? m.url : undefined} alt="" {...(i === 0 && { fetchpriority: 'high' })}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${i === slide ? `opacity-100 ${reduced ? '' : 'story-drift'}` : 'opacity-0'}`} />
      ))}
      {!count && reel && (still || isSlowConnection()
        ? <img src={reel.posterUrl} alt="" {...{ fetchpriority: 'high' }} className="absolute inset-0 size-full object-cover" />
        : <video key={reel._id} autoPlay muted loop playsInline preload="metadata" poster={reel.posterUrl} aria-hidden className="absolute inset-0 size-full object-cover">{videoSources(reel)}</video>)}
      <div aria-hidden className="absolute inset-0 bg-linear-to-t from-night/90 via-night/30 to-transparent" />
      {count > 1 && (
        <>
          <button type="button" aria-hidden tabIndex={-1} onClick={() => show(slide - 1)} className="absolute inset-y-0 left-0 w-1/3" />
          <button type="button" aria-hidden tabIndex={-1} onClick={() => show(slide + 1)} className="absolute inset-y-0 right-0 w-2/3" />
        </>
      )}

      <div className={`pointer-events-none relative w-full pb-[min(28px,3svh)] [&_a]:pointer-events-auto [&_button]:pointer-events-auto ${GUTTER}`}>
        <div className={WIDE}>
          {intent && <p className="mb-4">{ADAPTED[intent].notice} <button type="button" onClick={reset} className="min-h-10 underline underline-offset-4">Show everything</button></p>}
          <h1 className="display text-[clamp(3.5rem,min(8.5vw,19svh),9rem)] leading-[0.88]">
            <span className="block">We shoot, </span><span className="block">cut and grade.</span>
          </h1>
          <p className="bracket mt-[min(16px,2svh)] flex items-center text-lg leading-6"><span>Weddings, corporate events<br className="sm:hidden" /><span className="max-sm:hidden">, </span>brand films and reels</span></p>
          <div className="mt-[min(24px,3svh)] flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={onStart}>{intent ? ADAPTED[intent].cta : 'Book a shoot'}</Button>
            <button type="button" disabled={!settings?.showreel} onClick={() => { setOpen(true); track('reel_play') }} className={buttonClass('solid')}><Icon name="play" className="size-4" />Watch showreel</button>
          </div>
          <div className="mt-[min(28px,3svh)] flex min-h-11 items-center gap-4 pr-14 text-sm md:pr-44">
            <PauseButton short />
            {count > 1 && (
              <div role="group" aria-label="Pictures" className="flex flex-1 border-x border-snow/60">
                {slides.map((m, i) => (
                  <button key={m._id} type="button" aria-label={`Picture ${i + 1} of ${count}`} aria-current={i === slide} onClick={() => show(i)} className="relative h-11 flex-1 overflow-hidden text-snow/60 hover:text-snow">
                    <span aria-hidden className="ruler absolute inset-x-0 bottom-3 h-3" />
                    {i === slide && <span key={slide} aria-hidden className={`absolute inset-x-0 bottom-3 h-6 border-l-2 border-safelight ${reduced ? '' : 'playhead'}`} />}
                  </button>
                ))}
              </div>
            )}
            {count > 1 && <p aria-hidden className="tabular-nums max-sm:hidden">{String(slide + 1).padStart(2, '0')} / {String(count).padStart(2, '0')}</p>}
            {(slides[0] ?? reel)?.url?.startsWith('/demo/') && <p className="text-muted">Demo pictures</p>}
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

/** The showreel starts as a small frame between two titles, and scrolling opens it to the full screen. */
export function Statement() {
  const { data: s } = useSettings()
  const reduced = useReducedMotion()
  const phone = useMediaQuery('(max-width: 640px)')
  const box = useRef<HTMLDivElement>(null)
  const reel = (phone && s?.showreelVertical) || s?.showreel
  useGSAP(() => {
    if (reduced) return
    gsap.fromTo(box.current, { '--open': 0 }, { '--open': 1, ease: 'none', scrollTrigger: { trigger: box.current, start: 'top 60%', end: 'bottom 115%', scrub: 0.4 } })
  }, { dependencies: [reduced], revertOnUpdate: true })
  return (
    <div>
      <div ref={box} className={reduced ? 'h-svh' : 'h-[230svh]'} style={{ '--open': 1 } as CSSProperties}>
        <div className="sticky top-0 h-svh overflow-hidden">
          <div className="opening absolute inset-0">{s ? <Thumb media={reel} auto className="size-full"><div aria-hidden className="absolute inset-0 bg-linear-to-b from-ink/75 via-ink/15 to-ink/80" /></Thumb> : <div className="grid size-full place-items-center bg-panel text-muted">Loading the film</div>}</div>
          <div aria-hidden className="opening-marks ticks absolute" />
          <div className={`relative flex h-full flex-col justify-between pt-24 pb-10 ${GUTTER}`}>
            <h2 className="contents">
              <span className="display opening-left block text-[clamp(4.5rem,15vw,17rem)]">Big days. </span>
              <span className="display opening-right block text-right text-[clamp(4rem,15vw,17rem)]">Shot like films.</span>
            </h2>
          </div>
          {reel?.url?.startsWith('/demo/') && <p className="absolute bottom-4 left-4 text-sm sm:left-6 lg:left-8">Demo film</p>}
        </div>
      </div>
      <div className={`${GUTTER} py-20 lg:py-28`}>
        <div className={`${WIDE} flex flex-wrap justify-between gap-10`}>
          <ul className="stagger flex gap-6 text-lg md:grid md:gap-1">{['Shoot', 'Edit', 'Grade'].map((x) => <li key={x} className="rise bracket">{x}</li>)}</ul>
          <p className="ink-fill max-w-[40ch] text-xl">{s?.ownerName ?? 'The director'} directs your shoot and grades it too. The look you agree on set is the look you get.</p>
        </div>
      </div>
    </div>
  )
}
