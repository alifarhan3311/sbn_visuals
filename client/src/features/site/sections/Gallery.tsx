import { useEffect, useRef, useState } from 'react'
import type Slider from 'smooothy'
import { buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { PauseButton } from '@/components/ui/PauseButton'
import { GUTTER, Section } from '@/components/ui/Section'
import { Thumb, useOnScreen } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { useSettings } from '@/hooks/useSite'
import { gsap } from '@/lib/gsap'
import { usePlayback } from '@/lib/playback'
import type { Media } from '@/types/api'
import { pill } from './Work'

const isDemo = (m: Media) => m.url?.startsWith('/demo/') ?? false
const TABS = { all: 'All', wedding: 'Weddings', corporate: 'Corporate' }

export function Gallery() {
  const { data: settings } = useSettings()
  const [tab, setTab] = useState<keyof typeof TABS>('all')
  const [open, setOpen] = useState<number | null>(null)
  const sets = { wedding: settings?.galleryWedding ?? [], corporate: settings?.galleryCorporate ?? [] }
  // Two wedding files, then one corporate, so both show from the start.
  const mixed = sets.wedding.flatMap((m, i) => (i % 2 ? [m, ...sets.corporate.slice((i - 1) / 2, (i + 1) / 2)] : [m]))
  const both = [...mixed, ...sets.corporate].filter((m, i, list) => list.findIndex((x) => x._id === m._id) === i)
  if (!both.length) return null
  const files = tab === 'all' ? both : sets[tab]
  const tabs = (['all', 'wedding', 'corporate'] as const).filter((t) => t === 'all' || sets[t].length)
  const rows = files.length > 5 ? [0, 1] : [0]
  return (
    <Section
      id="gallery" title="Gallery" aside={<div className="flex items-center gap-6">{files.some(isDemo) && <p className="text-muted">Demo pictures, not our shoots</p>}<PauseButton /></div>}
      bleed={(
        <>
          {tabs.length > 2 && (
            <div role="group" aria-label="Filter the gallery" className={`mb-8 flex flex-wrap gap-x-6 ${GUTTER}`}>
              {tabs.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)} className={pill}>{TABS[t]}</button>)}
            </div>
          )}
          <div className="grid gap-3 lg:gap-4">
            {rows.map((r) => <Strip key={`${tab}${r}`} files={files} pick={(i) => i % rows.length === r} back={r === 1} onOpen={setOpen} />)}
          </div>
        </>
      )}
    >
      <div className="mt-8"><button type="button" onClick={() => setOpen(0)} className={buttonClass('primary')}>View all {files.length}</button></div>
      {open !== null && files[open] && <Viewer files={files} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </Section>
  )
}

/** Enough pictures that the loop never shows its seam, whatever the screen. */
const LOOP = 12

/** An endless row that drifts by itself and can be thrown left or right. With reduced motion it is a plain scrolling row. */
function Strip({ files, pick, back, onOpen }: { files: Media[]; pick: (i: number) => boolean; back: boolean; onOpen: (i: number) => void }) {
  const reduced = useReducedMotion()
  const paused = usePlayback((s) => s.paused)
  const [box, seen] = useOnScreen<HTMLUListElement>(true, 0.05)
  const slider = useRef<Slider | null>(null)
  const held = useRef(false)
  const from = useRef(0)
  const row = files.map((media, index) => ({ media, index })).filter(({ index }) => pick(index))
  const items = reduced ? row : Array.from({ length: Math.max(1, Math.ceil(LOOP / row.length)) }, () => row).flat()

  useEffect(() => {
    if (reduced || !seen || slider.current) return
    let gone = false
    void import('smooothy').then(({ default: Core }) => {
      if (gone || !box.current) return
      const width = box.current.firstElementChild!.getBoundingClientRect().width
      slider.current = new Core(box.current, { infinite: true, snap: false, dragSensitivity: 1 / width, onResize: (core) => { core.config.dragSensitivity = 1 / core.viewport.itemWidth } })
    })
    return () => { gone = true }
  }, [reduced, seen, box])
  useEffect(() => () => { slider.current?.destroy(); slider.current = null }, [reduced])

  useEffect(() => {
    if (reduced || !seen) return
    const tick = (_: number, ms: number) => {
      const core = slider.current
      if (!core) return
      if (!paused && !held.current && !core.isDragging) core.target += (back ? 1 : -1) * Math.min(ms, 50) * 0.00011
      core.update()
      box.current?.style.setProperty('--lean', `${Math.max(-7, Math.min(7, (core.target - core.current) * 9))}deg`)
    }
    gsap.ticker.add(tick)
    return () => gsap.ticker.remove(tick)
  }, [reduced, seen, paused, back, box])

  return (
    <div className={reduced ? '' : 'row-view overflow-hidden'}>
      <ul
        ref={box} className={`${back ? 'from-left' : 'from-right'} no-bar flex items-start select-none ${reduced ? 'overflow-x-auto' : ''}`}
        onPointerEnter={(e) => { held.current = e.pointerType === 'mouse' }} onPointerLeave={() => { held.current = false }}
        onPointerDown={(e) => { from.current = e.clientX }}
        onClickCapture={(e) => { if (e.detail && Math.abs(e.clientX - from.current) > 6) { e.preventDefault(); e.stopPropagation() } }}
      >
        {items.map(({ media: m, index }, n) => (
          <li key={n} aria-hidden={n >= row.length || undefined} className="w-[58vw] shrink-0 pr-3 sm:w-[34vw] lg:w-[21vw] lg:pr-4">
            <button
              type="button" tabIndex={n >= row.length ? -1 : undefined} onClick={() => onOpen(index)} aria-label={`Open ${m.resourceType === 'video' ? 'video' : 'picture'} ${index + 1}${m.alt ? `: ${m.alt}` : ''}`}
              onFocus={(e) => { if (!reduced && e.currentTarget.matches(':focus-visible')) { held.current = true; slider.current?.goToIndex(n); e.currentTarget.closest('div')!.scrollLeft = 0 } }} onBlur={() => { held.current = false }}
              className="lean group relative block w-full -outline-offset-2"
            >
              <Thumb media={m} auto className="[&>img]:pointer-events-none [&>img]:transition-transform [&>img]:duration-500 [&>img]:group-hover:scale-105" style={{ aspectRatio: m.width && m.height ? `${Math.max(m.width / m.height, 0.8)}` : '4 / 3' }} />
              {m.resourceType === 'video' && <span aria-hidden className="absolute top-3 left-3 text-snow"><Icon name="play" /></span>}
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Viewer({ files, index, onIndex, onClose }: { files: Media[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const media = files[index]!
  const touch = useRef<number | null>(null)
  const step = (by: number) => onIndex((index + by + files.length) % files.length)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (by && !(e.target as HTMLElement).closest('input')) step(by)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const arrow = 'grid size-12 shrink-0 place-items-center bg-snow text-night hover:bg-safelight'
  return (
    <Dialog label="Gallery" onClose={onClose} className="full h-dvh w-screen bg-night">
      <div className="flex h-dvh flex-col">
        <div className="flex items-center justify-between pl-5"><p aria-live="polite" className="font-semibold">{index + 1} of {files.length}</p><CloseButton onClose={onClose} className="min-h-12" /></div>
        <div className="min-h-0 flex-1 px-2 sm:px-6" onTouchStart={(e) => { touch.current = (e.target as HTMLElement).closest('input') ? null : e.touches[0]!.clientX }}
          onTouchEnd={(e) => { const moved = touch.current === null ? 0 : e.changedTouches[0]!.clientX - touch.current; if (Math.abs(moved) > 50) step(moved < 0 ? 1 : -1) }}>
          {media.resourceType === 'video'
            ? <Player key={media._id} media={media} title={media.alt || 'Gallery video'} autoPlay className="h-full" />
            : <img key={media._id} src={media.url} alt={media.alt ?? ''} width={media.width} height={media.height} className="size-full object-contain" />}
        </div>
        <div className="flex items-center justify-center gap-3 p-4">
          <button type="button" aria-label="Previous" onClick={() => step(-1)} className={arrow}><Icon name="left" /></button>
          <button type="button" aria-label="Next" onClick={() => step(1)} className={arrow}><Icon name="right" /></button>
        </div>
      </div>
    </Dialog>
  )
}
