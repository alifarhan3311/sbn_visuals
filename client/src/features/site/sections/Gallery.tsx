import { useEffect, useRef, useState } from 'react'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { Section } from '@/components/ui/Section'
import { Thumb } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { useSettings } from '@/hooks/useSite'
import type { Media } from '@/types/api'
import { pill } from './Work'

const FIRST = 16
const isDemo = (m: Media) => m.url?.startsWith('/demo/') ?? false
const TABS = { all: 'All', wedding: 'Weddings', corporate: 'Corporate' }

export function Gallery() {
  const { data: settings } = useSettings()
  const [tab, setTab] = useState<keyof typeof TABS>('all')
  const [all, setAll] = useState(false)
  const [open, setOpen] = useState<number | null>(null)
  const sets = { wedding: settings?.galleryWedding ?? [], corporate: settings?.galleryCorporate ?? [] }
  // Two wedding files, then one corporate, so both show before "Show all".
  const mixed = sets.wedding.flatMap((m, i) => (i % 2 ? [m, ...sets.corporate.slice((i - 1) / 2, (i + 1) / 2)] : [m]))
  const both = [...mixed, ...sets.corporate].filter((m, i, list) => list.findIndex((x) => x._id === m._id) === i)
  if (!both.length) return null
  const files = tab === 'all' ? both : sets[tab]
  const shown = all ? files : files.slice(0, FIRST)
  const tabs = (['all', 'wedding', 'corporate'] as const).filter((t) => t === 'all' || sets[t].length)
  return (
    <Section id="gallery" title="Gallery" aside={files.some(isDemo) && <p className="text-base text-muted">Demo pictures, not our shoots</p>}>
      {tabs.length > 2 && (
        <div role="group" aria-label="Filter the gallery" className="mb-6 flex flex-wrap gap-2">
          {tabs.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setAll(false) }} className={pill}>{TABS[t]}</button>)}
        </div>
      )}
      <ul className="columns-2 gap-3 md:columns-3 md:gap-4 xl:columns-4">
        {shown.map((m, i) => (
          <li key={m._id} className="mb-3 break-inside-avoid md:mb-4">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open ${m.resourceType === 'video' ? 'video' : 'picture'} ${i + 1}${m.alt ? `: ${m.alt}` : ''}`} className="group relative block w-full rounded-2xl md:rounded-3xl">
              <Thumb media={m} auto className="rounded-2xl md:rounded-3xl [&>img]:transition-transform [&>img]:duration-500 [&>img]:group-hover:scale-105" style={{ aspectRatio: m.width && m.height ? `${m.width} / ${m.height}` : '4 / 3' }} />
              {m.resourceType === 'video' && <span aria-hidden className="absolute top-3 left-3 grid size-9 place-items-center rounded-full bg-night/70 text-snow"><Icon name="play" className="size-4" /></span>}
            </button>
          </li>
        ))}
      </ul>
      {files.length > shown.length && <button type="button" onClick={() => setAll(true)} className={`${pill} mt-6`}>Show all {files.length}</button>}
      {open !== null && files[open] && <Viewer files={files} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </Section>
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
  const arrow = 'grid size-12 shrink-0 place-items-center rounded-full bg-snow text-night hover:bg-pink'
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
