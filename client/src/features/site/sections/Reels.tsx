import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, buttonClass } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { Section } from '@/components/ui/Section'
import { Thumb, useOnScreen, videoSources } from '@/components/work/Frame'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects } from '@/hooks/useSite'
import { goToClip } from '@/lib/sequence'
import type { Project } from '@/types/api'
import { useExport } from '../exportStore'
import { isReel, StarButton, typeLine } from './Work'

const TILT = ['md:-rotate-2', 'md:rotate-1', 'md:-rotate-1', 'md:rotate-2']

export function Reels() {
  const { data } = useProjects()
  const [open, setOpen] = useState<number | null>(null)
  const row = useRef<HTMLUListElement>(null)
  const reels = (data?.items ?? []).filter((p) => isReel(p) && (p.reel ?? p.cover)?.url)
  if (!reels.length) return null
  const slide = (by: number) => row.current?.scrollBy({ left: by * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <Section
      id="reels" title="Reels" field="on-pink" intro="Shot tall, for your phone. Tap one to watch it full screen."
      aside={reels.length > 4 && <div className="hidden gap-2 md:flex"><button type="button" aria-label="Earlier reels" onClick={() => slide(-1)} className="grid size-12 place-items-center rounded-full bg-paper text-ink"><Icon name="left" /></button><button type="button" aria-label="More reels" onClick={() => slide(1)} className="grid size-12 place-items-center rounded-full bg-paper text-ink"><Icon name="right" /></button></div>}
    >
      <ul ref={row} className="no-bar -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 py-4 sm:-mx-6 sm:px-6 md:gap-6 lg:-mx-10 lg:px-10">
        {reels.map((p, i) => (
          <li key={p._id} className={`w-[68vw] max-w-[380px] shrink-0 snap-center transition-transform hover:rotate-0 md:w-auto md:max-w-[440px] md:min-w-[260px] md:flex-1 md:snap-start ${TILT[i % TILT.length]}`}>
            <button type="button" onClick={() => setOpen(i)} className="block w-full rounded-[28px] text-left">
              <Thumb media={p.reel ?? p.cover} auto className="aspect-[9/16] rounded-[28px]">
                <div aria-hidden className="absolute inset-0 bg-linear-to-t from-night/80 via-transparent to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-snow"><p className="text-2xl leading-7 font-bold"><span className="sr-only">Watch </span>{p.title}</p><p className="mt-1 text-base">{typeLine(p)}</p></div>
              </Thumb>
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <ReelViewer reels={reels} start={open} onClose={() => setOpen(null)} />}
    </Section>
  )
}

/** One reel per screen; swipe or scroll for the next, the way people already watch them. */
function ReelViewer({ reels, start, onClose }: { reels: Project[]; start: number; onClose: () => void }) {
  const list = useRef<HTMLUListElement>(null)
  const [muted, setMuted] = useState(true)
  const reduced = useReducedMotion()
  useEffect(() => { list.current?.children[start]?.scrollIntoView({ behavior: 'instant' }) }, [start])
  const step = (by: number) => list.current?.scrollBy({ top: by * list.current.clientHeight, behavior: reduced ? 'instant' : 'smooth' })
  const round = 'grid size-12 place-items-center rounded-full bg-night/70 text-snow hover:bg-night md:bg-snow/20 md:hover:bg-snow/35'
  return (
    <Dialog label="Reels" onClose={onClose} className="full site h-dvh w-screen !overflow-hidden">
      <ul ref={list} onKeyDown={(e) => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (by) { e.preventDefault(); step(by) } }} className="no-bar h-full snap-y snap-mandatory overflow-y-auto overscroll-contain">
        {reels.map((p) => <Slide key={p._id} project={p} muted={muted} onClose={onClose} />)}
      </ul>
      <div className="absolute top-3 right-3 flex flex-col gap-2 sm:top-5 sm:right-5">
        <button type="button" aria-label="Close" onClick={onClose} className={`${round} text-xl`}>✕</button>
        <button type="button" aria-pressed={!muted} aria-label="Sound" onClick={() => setMuted(!muted)} className={round}><Icon name={muted ? 'mute' : 'sound'} /></button>
        <button type="button" aria-label="Previous reel" onClick={() => step(-1)} className={`${round} max-md:hidden`}><Icon name="left" className="size-5 rotate-90" /></button>
        <button type="button" aria-label="Next reel" onClick={() => step(1)} className={`${round} max-md:hidden`}><Icon name="right" className="size-5 rotate-90" /></button>
      </div>
    </Dialog>
  )
}

function Slide({ project: p, muted, onClose }: { project: Project; muted: boolean; onClose: () => void }) {
  const [box, on] = useOnScreen<HTMLLIElement>(true, 0.7)
  const video = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
  const reduced = useReducedMotion()
  const media = p.reel ?? p.cover!
  const isVideo = media.resourceType === 'video'
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (on && !reduced) { v.currentTime = 0; void v.play().catch(() => {}) } else v.pause()
  }, [on, reduced])
  const book = () => { useExport.getState().setService('vertical-content'); onClose(); setTimeout(() => goToClip('export'), 60) }
  return (
    <li ref={box} className="relative grid h-dvh snap-start place-items-center">
      <div className="relative h-full max-w-full overflow-hidden sm:my-6 sm:h-[calc(100dvh-48px)] sm:rounded-[28px]" style={{ aspectRatio: '9 / 16' }}>
        {isVideo
          ? <video ref={video} muted={muted} loop playsInline preload={on ? 'auto' : 'metadata'} poster={media.posterUrl} aria-label={p.title} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} className="size-full object-cover">{videoSources(media)}</video>
          : <img src={media.url} alt={media.alt ?? ''} className="size-full object-cover" />}
        {isVideo && (
          <button type="button" aria-label={playing ? `Pause ${p.title}` : `Play ${p.title}`} onClick={() => void (playing ? video.current?.pause() : video.current?.play().catch(() => {}))} className="absolute inset-0 grid place-items-center">
            {!playing && <span className="grid size-20 place-items-center rounded-full bg-snow text-night"><Icon name="play" className="size-9" /></span>}
          </button>
        )}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-linear-to-t from-night/90 to-transparent p-5 pt-24 [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
          <h2 className="text-2xl leading-7 font-bold">{p.title}</h2><p className="mt-1 text-base">{typeLine(p)}</p>
          <div className="mt-4 flex items-center gap-2"><Button variant="primary" onClick={book}>I want one</Button><Link to={`/work/${p.slug}`} preventScrollReset onClick={onClose} className={buttonClass('solid')}>Details</Link><StarButton project={p} /></div>
        </div>
      </div>
    </li>
  )
}
