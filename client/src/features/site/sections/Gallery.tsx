import { useEffect, useState } from 'react'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Section } from '@/components/ui/Section'
import { Thumb } from '@/components/work/Frame'
import { Player } from '@/components/work/Player'
import { useSettings } from '@/hooks/useSite'
import type { Media } from '@/types/api'

const FIRST = 12
const isDemo = (m: Media) => m.url?.startsWith('/demo/') ?? false
const toggle = 'meta h-11 px-4 text-muted hover:text-paper aria-pressed:bg-paper aria-pressed:text-ink'

export function Gallery() {
  const { data: settings } = useSettings()
  const [tab, setTab] = useState<'all' | 'wedding' | 'corporate'>('all')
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
    <Section id="gallery" label="C03_GALLERY" title={['The', 'gallery']} intro="Weddings and corporate events, in pictures and short clips.">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        {tabs.length > 2 && (
          <div role="group" aria-label="Filter the gallery" className="flex border border-line">
            {tabs.map((t) => <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setAll(false) }} className={toggle}>{{ all: 'ALL', wedding: 'WEDDINGS', corporate: 'CORPORATE' }[t]}</button>)}
          </div>
        )}
        {files.some(isDemo) && <p className="meta text-muted">DEMO: STOCK FOOTAGE, NOT OUR WORK</p>}
      </div>
      <ul className="columns-2 gap-3 md:columns-3 lg:columns-4">
        {shown.map((m, i) => (
          <li key={m._id} className="mb-3 break-inside-avoid">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open ${m.resourceType === 'video' ? 'video' : 'picture'} ${i + 1}${m.alt ? `: ${m.alt}` : ''}`} data-cursor="bracket" className="relative block w-full">
              <Thumb media={m} style={{ aspectRatio: m.width && m.height ? `${m.width} / ${m.height}` : '4 / 3' }} />
              {m.resourceType === 'video' && <span aria-hidden className="meta absolute bottom-2 left-2 bg-ink/80 px-2 py-1">►</span>}
            </button>
          </li>
        ))}
      </ul>
      {files.length > shown.length && <button type="button" onClick={() => setAll(true)} className="meta mt-6 h-11 border border-line px-5 hover:bg-panel">Show all {files.length}</button>}
      {open !== null && files[open] && <Viewer files={files} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />}
    </Section>
  )
}

function Viewer({ files, index, onIndex, onClose }: { files: Media[]; index: number; onIndex: (i: number) => void; onClose: () => void }) {
  const media = files[index]!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (step && !(e.target as HTMLElement).closest('input')) onIndex((index + step + files.length) % files.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, files.length, onIndex])
  const arrow = 'meta h-11 px-4 hover:bg-line'
  return (
    <Dialog label="Gallery" onClose={onClose} className="w-[min(1200px,96vw)] border border-line">
      <div className="flex items-center justify-between pl-4"><p className="meta" aria-live="polite">{index + 1} / {files.length}</p><CloseButton onClose={onClose} /></div>
      {media.resourceType === 'video'
        ? <Player key={media._id} media={media} title={media.alt || 'Gallery video'} autoPlay className="h-[72dvh]" />
        : <img key={media._id} src={media.url} alt={media.alt ?? ''} width={media.width} height={media.height} className="h-[72dvh] w-full bg-ink object-contain" />}
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => onIndex((index - 1 + files.length) % files.length)} className={arrow}>◄ PREVIOUS</button>
        <button type="button" onClick={() => onIndex((index + 1) % files.length)} className={arrow}>NEXT ►</button>
      </div>
    </Dialog>
  )
}
