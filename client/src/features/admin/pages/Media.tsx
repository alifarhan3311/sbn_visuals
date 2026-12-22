import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { inputClass } from '../Form'
import { MediaLibrary, preview, type LibraryMedia } from '../MediaPicker'
import { Confirm, Drawer, Failed, Loading, PageHead, toast, toastError } from '../ui'

export default function MediaPage() {
  const [open, setOpen] = useState<string | null>(null)
  return <><PageHead title="Media library" /><MediaLibrary onPick={(m) => setOpen(m._id)} />{open && <Detail key={open} id={open} onClose={() => setOpen(null)} />}</>
}

function Detail({ id, onClose }: { id: string; onClose: () => void }) {
  const client = useQueryClient()
  const { data: m, error } = useQuery({ queryKey: ['admin', 'media-item', id], queryFn: () => api.get<LibraryMedia & { usedIn: { model: string; title: string }[]; bytes?: number }>(`/admin/media/${id}`) })
  const [alt, setAlt] = useState<string>()
  const [deleting, setDeleting] = useState(false)
  const done = (message: string) => () => { toast(message); void client.invalidateQueries({ queryKey: ['admin', 'media'] }); onClose() }
  const save = useMutation({ mutationFn: () => api.patch(`/admin/media/${id}`, { alt }), onSuccess: done('Saved'), onError: toastError })
  const remove = useMutation({ mutationFn: () => api.delete(`/admin/media/${id}`), onSuccess: done('Deleted'), onError: (e) => { setDeleting(false); toastError(e) } })
  if (error) return <Drawer title="File" onClose={onClose}><Failed error={error} /></Drawer>
  if (!m) return <Drawer title="File" onClose={onClose}><Loading /></Drawer>
  return (
    <Drawer title={m.originalName ?? m.publicId} onClose={onClose} footer={<><Button variant="primary" disabled={alt === undefined || save.isPending} onClick={() => save.mutate()}>Save</Button><a href={m.url} target="_blank" rel="noreferrer" className={buttonClass('outline')}>Open file</a><Button variant="danger" className="ml-auto" disabled={m.usedIn.length > 0} onClick={() => setDeleting(true)}>Delete</Button></>}>
      {m.resourceType === 'video' ? <video controls preload="metadata" src={m.url} poster={m.posterUrl} className="max-h-[50dvh] w-full bg-ink" /> : preview(m) ? <img src={preview(m)} alt={m.alt ?? ''} className="max-h-[50dvh] w-full object-contain" /> : <div className="hatch aspect-video" />}
      <label htmlFor="m-alt" className="meta mt-6 mb-2 block">Description for people who cannot see it</label>
      <input id="m-alt" value={alt ?? m.alt ?? ''} onChange={(e) => setAlt(e.target.value)} className={inputClass} />
      <p className="meta mt-4 text-muted">{[m.format, m.width && `${m.width}×${m.height}`, m.duration && `${m.duration.toFixed(1)}s`, m.bytes && `${(m.bytes / 1e6).toFixed(1)} MB`, dateTime(m.createdAt)].filter(Boolean).join(' · ')}</p>
      <h3 className="mt-6 mb-2 font-semibold">Used in</h3>
      {m.usedIn.length ? <><ul>{m.usedIn.map((u, i) => <li key={i}>{u.title} <span className="text-muted">({u.model})</span></li>)}</ul><p className="mt-2 text-sm text-muted">Remove it from these places before deleting it.</p></> : <p className="text-muted">Not used anywhere.</p>}
      {deleting && <Confirm title="Delete this file?" body="It disappears from the library. The original stays in storage." onConfirm={() => remove.mutate()} onClose={() => setDeleting(false)} />}
    </Drawer>
  )
}
