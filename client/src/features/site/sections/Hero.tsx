import { useEffect, useRef, useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Brackets, videoSources } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { isSlowConnection } from '@/hooks/useConnection'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects, useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { gsap, useGSAP } from '@/lib/gsap'
import { useIntent, type Intent } from '@/lib/intent'
import { goToClip, useSequence } from '@/lib/sequence'

const FRAME = { '16:9': 'aspect-video w-full', '9:16': 'aspect-[9/16] h-full', '1:1': 'aspect-square h-full' }

const ADAPTED: Record<Intent, { cta: string; notice: string }> = {
  vertical: { cta: 'Start a reel', notice: 'Showing vertical work first.' },
  product: { cta: 'Start a product shoot', notice: 'Showing product work first.' },
  wedding: { cta: 'Book your wedding', notice: 'Showing wedding work first.' },
  corporate: { cta: 'Book corporate coverage', notice: 'Showing corporate work first.' },
  event: { cta: 'Book event coverage', notice: 'Showing event work first.' },
  brand: { cta: 'Start a brand film', notice: 'Showing brand films first.' },
}

export function Hero({ onStart }: { onStart: () => void }) {
  const { data: settings } = useSettings()
  const aspect = useSequence((s) => s.aspect)
  const reduced = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [wantsPlay, setWantsPlay] = useState(!isSlowConnection())
  const picture = useRef<HTMLDivElement>(null)
  const { value, dismissed, reset } = useIntent()
  const intent = dismissed ? null : value
  const { data: projects } = useProjects()
  const matching = intent && intent !== 'vertical' ? projects?.items.find((p) => p.type.startsWith(intent) && p.reel?.resourceType === 'video')?.reel : undefined
  const reel = aspect === '9:16' || (intent === 'vertical' && aspect === '16:9') ? (settings?.showreelVertical ?? settings?.showreel) : (matching ?? settings?.showreel)

  const slides = settings?.heroImages?.filter((m) => m.url) ?? []
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const turning = slides.length > 1 && !paused && !reduced && !open
  useEffect(() => {
    if (!turning) return
    const timer = setInterval(() => { if (!document.hidden) setSlide((n) => n + 1) }, 6000)
    return () => clearInterval(timer)
  }, [turning, slides.length])
  const first = slides[0] ?? reel

  // The hero is the only place on the site that dissolves.
  useGSAP(() => {
    if (reduced || !first) return
    gsap.from(picture.current, { opacity: 0, duration: 1.1, ease: 'power1.out' })
  }, { dependencies: [first?._id, reduced] })

  return (
    <section id="hero" data-clip="C01_HERO" tabIndex={-1} className="flex min-h-svh flex-col px-3 pt-[calc(var(--hud-h)+12px)] pb-[calc(var(--timeline-h)+12px)] sm:px-6">
      <div className="relative flex min-h-[520px] flex-1 items-center justify-center overflow-hidden bg-panel">
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
          <div ref={picture} className={`relative shrink-0 ${aspect === '16:9' ? 'size-full' : FRAME[aspect]}`}>
            {slides.map((m, i) => (
              // The first picture loads with the page, each later one while the one before it is up.
              <img key={m._id} src={i === 0 || (i <= slide + 1 && !reduced) ? m.url : undefined} alt="" {...(i === 0 && { fetchpriority: 'high' })}
                className={`absolute inset-0 size-full object-cover transition-opacity duration-1000 motion-reduce:transition-none ${i === slide % slides.length ? 'opacity-100' : 'opacity-0'}`} />
            ))}
            {!slides.length && reel && (
              <>
                <img src={reel.posterUrl} alt="" {...{ fetchpriority: 'high' }} className="absolute inset-0 size-full object-cover" />
                {wantsPlay && !reduced && (
                  <video key={reel._id} autoPlay muted loop playsInline preload="metadata" poster={reel.posterUrl} aria-hidden className="absolute inset-0 size-full object-cover">
                    {videoSources(reel)}
                  </video>
                )}
              </>
            )}
            <div aria-hidden className={`absolute inset-0 ${slides.length ? 'bg-ink/55' : 'bg-ink/45'}`} />
          </div>
        </div>
        <Brackets className="inset-3" />
        <div aria-hidden className="pointer-events-none absolute inset-[5%] hidden border border-dashed border-paper/20 sm:block" />
        <div aria-hidden className="pointer-events-none absolute inset-[10%] hidden border border-dashed border-paper/12 sm:block" />
        <span aria-hidden className="display absolute top-7 right-8 text-2xl text-paper/50">SBN</span>

        <div className="relative flex w-full flex-col self-stretch p-7 sm:p-[6.5%]">
          <p className="meta text-paper/90">SBN VISUALS<br />SCENE 01 — KARACHI{first?.url?.startsWith('/demo/') && <><br />DEMO: STOCK FOOTAGE</>}</p>
          {intent && <p className="mt-3 text-sm">{ADAPTED[intent].notice} <button type="button" onClick={reset} className="min-h-8 underline underline-offset-4">Show everything</button></p>}
          <h1 className="display mt-auto text-[clamp(3.25rem,12.5vw,12.5rem)] leading-[0.82]">
            <span className="block">We shoot, </span><span className="block">cut, and </span><span className="block">grade.</span>
          </h1>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={onStart}>{intent ? ADAPTED[intent].cta : 'Start a project'}</Button>
            <button type="button" disabled={!settings?.showreel} onClick={() => { setOpen(true); track('reel_play') }} className={buttonClass('outline', 'bg-ink/60')}>► Play showreel</button>
            {!slides.length && !wantsPlay && !reduced && <Button variant="ghost" onClick={() => setWantsPlay(true)}>Tap to play background</Button>}
            {slides.length > 1 && !reduced && <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Play the background pictures' : 'Pause the background pictures'} className={buttonClass('outline', 'bg-ink/60')}>{paused ? 'Play' : 'Pause'}</button>}
            <a href="#work" onClick={(e) => { e.preventDefault(); goToClip('work') }} aria-label="Scroll to work" className="ml-auto hidden h-14 w-8 justify-center sm:flex">
              <svg aria-hidden viewBox="0 0 12 48" className="h-12 fill-paper"><path d="M5.5 0h1v37h-1zM0 34h12v6l-6 7-6-7z" /></svg>
            </a>
          </div>
        </div>
      </div>
      {open && (
        <Dialog label="Showreel" onClose={() => setOpen(false)} className="w-[min(1400px,96vw)] border border-line">
          <div className="flex items-center justify-between pl-4"><p className="meta">SBN_SHOWREEL</p><CloseButton onClose={() => setOpen(false)} /></div>
          <Player media={settings?.showreel} title="SBN Visuals showreel" autoPlay className="max-h-[80dvh]" />
        </Dialog>
      )}
    </section>
  )
}
