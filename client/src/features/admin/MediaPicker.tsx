import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { api, query } from '@/lib/api'
import { uploadFile } from '@/lib/upload'
import type { Page } from '@/types/admin'
import type { Media } from '@/types/api'
import { Drawer, Empty, toast, toastError } from './ui'

export type LibraryMedia = Media & { originalName?: string; publicId: string; createdAt: string; provider: string }
export const preview = (m?: Media | null) => (m?.resourceType === 'image' ? (m.posterUrl ?? m.url) : m?.posterUrl)

export function useUploader(access: 'public' | 'private' = 'public') {
  const client = useQueryClient()
  const [progress, setProgress] = useState<Record<string, number>>({})
  const upload = async (files: Iterable<File>) => {
    const saved: LibraryMedia[] = []
    for (const file of files) {
      try {
        saved.push(await uploadFile<LibraryMedia>(file, { signPath: '/admin/media/sign', savePath: '/admin/media', access, onProgress: (f) => setProgress((p) => ({ ...p, [file.name]: f })) }))
      } catch (error) {
        toastError(error)
      }
      setProgress(({ [file.name]: _, ...rest }) => rest)
    }
    if (saved.length) { toast(`${saved.length} file${saved.length > 1 ? 's' : ''} uploaded`); void client.invalidateQueries({ queryKey: ['admin', 'media'] }) }
    return saved
  }
  return { upload, progress }
}

export const Progress = ({ progress }: { progress: Record<string, number> }) => (
  <ul aria-live="polite">{Object.entries(progress).map(([name, f]) => (
    <li key={name} className="meta mt-2"><div className="flex justify-between"><span className="truncate">{name}</span><span>{Math.round(f * 100)}%</span></div><div className="mt-1 h-1 bg-line"><div className="h-full bg-scope" style={{ width: `${f * 100}%` }} /></div></li>
  ))}</ul>
)

export function MediaTile({ media, onClick, selected }: { media: LibraryMedia; onClick: () => void; selected?: boolean }) {
  const src = preview(media)
  return (
    <button type="button" onClick={onClick} aria-pressed={selected} className="group border border-line bg-panel text-left hover:border-muted aria-pressed:border-paper">
      <div className="hatch aspect-video overflow-hidden">{src ? <img src={src} alt="" loading="lazy" className="size-full object-cover" /> : media.resourceType === 'video' && media.url ? <video src={`${media.url}#t=0.5`} preload="metadata" muted className="size-full object-cover" /> : null}</div>
      <p className="truncate px-2 pt-2 text-sm leading-5">{media.alt || media.originalName || media.publicId}</p>
      <p className="meta px-2 pb-2 text-muted">{media.resourceType}{media.duration ? ` · ${Math.round(media.duration)}s` : media.width ? ` · ${media.width}×${media.height}` : ''}</p>
    </button>
  )
}

export function MediaLibrary({ type, onPick, onUploaded, picked }: { type?: 'image' | 'video'; onPick: (m: LibraryMedia) => void; onUploaded?: (m: LibraryMedia[]) => void; picked?: string[] }) {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<string>(type ?? '')
  const [page, setPage] = useState(1)
  const input = useRef<HTMLInputElement>(null)
  const { upload: send, progress } = useUploader()
  const upload = async (files: Iterable<File>) => { const saved = await send(files); if (saved.length) onUploaded?.(saved) }
  const { data } = useQuery({ queryKey: ['admin', 'media', q, kind, page], queryFn: () => api.get<Page<LibraryMedia>>(`/admin/media${query({ q, type: kind, page, limit: 48 })}`), placeholderData: (p) => p })
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void upload(e.dataTransfer.files) }}>
      <div className="mb-4 flex flex-wrap gap-2">
        <input type="search" data-search aria-label="Search media" placeholder="Search media" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} className={`${inputClass} max-w-xs`} />
        {!type && <select aria-label="File type" value={kind} onChange={(e) => { setKind(e.target.value); setPage(1) }} className={`${inputClass} w-auto!`}><option value="">All files</option><option value="image">Images</option><option value="video">Videos</option><option value="raw">Documents</option></select>}
        <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) void upload([...e.target.files]); e.target.value = '' }} />
        <Button variant="solid" onClick={() => input.current?.click()}>Upload</Button>
        <p className="self-center text-sm text-muted">or drop files here</p>
      </div>
      <Progress progress={progress} />
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">{data?.items.map((m) => <MediaTile key={m._id} media={m} selected={picked?.includes(m._id)} onClick={() => onPick(m)} />)}</div>
      {data?.items.length === 0 && <Empty>{q || kind ? 'No files match.' : 'No files yet. Upload the first one.'}</Empty>}
      {data && data.pages > 1 && <div className="mt-4 flex items-center gap-3"><Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="meta">{page} / {data.pages}</span><Button disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
    </div>
  )
}

export function MediaField({ value, type, onChange, label }: { value?: Media | null; type?: 'image' | 'video'; onChange: (m: Media | null) => void; label: string }) {
  const [open, setOpen] = useState(false)
  const src = preview(value)
  return (
    <div className="flex items-center gap-3 border border-line p-2">
      <div className="hatch aspect-video w-28 shrink-0 overflow-hidden">{src ? <img src={src} alt="" className="size-full object-cover" /> : value?.url && value.resourceType === 'video' ? <video src={`${value.url}#t=0.5`} preload="metadata" muted className="size-full object-cover" /> : null}</div>
      <Button onClick={() => setOpen(true)} aria-label={`${value ? 'Change' : 'Choose'} ${label}`}>{value ? 'Change' : 'Choose'}</Button>
      {value && <Button variant="ghost" onClick={() => onChange(null)} aria-label={`Remove ${label}`}>Remove</Button>}
      {open && <Drawer wide title={`Choose ${label.toLowerCase()}`} onClose={() => setOpen(false)}><MediaLibrary type={type} onPick={(m) => { onChange(m); setOpen(false) }} /></Drawer>}
    </div>
  )
}

export function MediaListField({ value, onChange, type = 'image', noun = 'stills', max }: { value: Media[]; onChange: (m: Media[]) => void; type?: 'image' | 'any'; noun?: string; max?: number }) {
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const move = (from: number, to: number) => { const next = [...value]; next.splice(to, 0, ...next.splice(from, 1)); onChange(next) }
  const add = (files: Media[]) => {
    const fresh = files.filter((m) => (type === 'image' ? m.resourceType === 'image' : m.resourceType !== 'raw') && !value.some((v) => v._id === m._id))
    const room = max === undefined ? fresh : fresh.slice(0, Math.max(0, max - value.length))
    if (room.length) onChange([...value, ...room])
    if (room.length < fresh.length) toast(`Only ${max} fit here`)
  }
  return (
    <div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((m, i) => (
          <li key={m._id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null) }} className="border border-line">
            <div className="hatch aspect-video overflow-hidden">{preview(m) ? <img src={preview(m)} alt={m.alt ?? ''} className="size-full object-cover" /> : m.url && <video src={`${m.url}#t=0.5`} preload="metadata" muted className="size-full object-cover" />}</div>
            <div className="flex justify-between"><button type="button" aria-label="Move earlier" disabled={i === 0} onClick={() => move(i, i - 1)} className="meta size-8 disabled:opacity-20">◄</button><button type="button" aria-label={`Remove from ${noun}`} onClick={() => onChange(value.filter((_, n) => n !== i))} className="meta size-8 text-muted">✕</button><button type="button" aria-label="Move later" disabled={i === value.length - 1} onClick={() => move(i, i + 1)} className="meta size-8 disabled:opacity-20">►</button></div>
          </li>
        ))}
      </ul>
      <Button className="mt-2" onClick={() => setOpen(true)}>Add {noun}</Button>
      {open && <Drawer wide title={`Add ${noun}`} onClose={() => setOpen(false)}><p className="mb-4 text-muted">Click a file to add it, click again to take it out. New uploads are added by themselves.</p><MediaLibrary type={type === 'image' ? 'image' : undefined} picked={value.map((v) => v._id)} onUploaded={add} onPick={(m) => (value.some((v) => v._id === m._id) ? onChange(value.filter((v) => v._id !== m._id)) : add([m]))} /></Drawer>}
    </div>
  )
}
