import { useMutation } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { sessionId } from '@/lib/analytics'
import { api } from '@/lib/api'
import type { Project } from '@/types/api'
import { useExport } from '../site/exportStore'

interface Result { lighting: string; grade: string; pacing: string; shotTypes: string[]; approach: string; items: Project[]; skippedLinks: number }

/** Phone photos are far larger than the model needs, so they are shrunk before upload. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(image.width, image.height))
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) })
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('That image could not be read'))), 'image/jpeg', 0.85))
}

export function References({ onDone }: { onDone: () => void }) {
  const { brief, setBrief } = useExport()
  const [files, setFiles] = useState<File[]>([])
  const [link, setLink] = useState('')
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])
  const run = useMutation({
    mutationFn: async () => {
      const form = new FormData()
      form.append('sessionId', sessionId)
      for (const f of files) form.append('images', await shrink(f).catch(() => { throw new Error(`${f.name} could not be read. Use a JPG, PNG or WebP image`) }), 'reference.jpg')
      if (link.trim()) form.append('links', link.trim())
      return api.post<Result>('/ai/references', form)
    },
  })
  const r = run.data
  const attach = () => {
    const note = `Reference look: ${r!.lighting}; ${r!.grade}`.slice(0, 480)
    setBrief({ objective: '', audience: '', deliverables: [], formats: [], timeline: '', rawInput: '', ...brief, shotTypes: [...new Set([...(brief?.shotTypes ?? []), ...r!.shotTypes])].slice(0, 12), references: [...(brief?.references ?? []), ...(link.trim() ? [link.trim()] : []), note].slice(-8) })
    onDone()
  }
  if (r) {
    return (
      <div>
        <dl className="border-b border-line">{[['LIGHTING', r.lighting], ['GRADE', r.grade], ['PACING', r.pacing], ['SHOTS', r.shotTypes.join(', ')]].map(([k, v]) => <div key={k} className="grid gap-1 border-t border-line py-2 sm:grid-cols-[8rem_1fr]"><dt className="meta self-center text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
        <h4 className="mt-4 font-semibold">How we'd shoot this</h4><p className="mt-1">{r.approach}</p>
        {r.items.length > 0 && <><h4 className="mt-4 font-semibold">Close to this in our work</h4><ul className="mt-1">{r.items.map((p) => <li key={p._id}><Link to={`/work/${p.slug}`} preventScrollReset className="inline-flex min-h-8 items-center underline underline-offset-4">{p.title}</Link></li>)}</ul></>}
        <div className="mt-4 flex flex-wrap gap-2"><Button variant="solid" onClick={attach}>Add to my enquiry</Button><Button variant="ghost" onClick={() => { run.reset(); setFiles([]); setLink('') }}>Try others</Button></div>
      </div>
    )
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); run.mutate() }}>
      <p className="text-lg leading-6 font-semibold">Show us a look you like</p><p className="mt-1 mb-3 text-muted">Up to 4 screenshots, or a YouTube link. We break down the light and grade.</p>
      <input id="rf-files" type="file" multiple accept="image/jpeg,image/png,image/webp" className="peer sr-only" onChange={(e) => { setFiles([...files, ...(e.target.files ?? [])].slice(0, 4)); e.target.value = '' }} />
      <label htmlFor="rf-files" className="meta inline-flex min-h-10 cursor-pointer items-center border border-muted/60 px-4 text-[13px] font-semibold uppercase peer-focus-visible:outline-2 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-safelight hover:bg-paper hover:text-ink">Choose images</label>
      {files.length > 0 && <ul className="mt-3 grid grid-cols-4 gap-2">{files.map((f, i) => <li key={urls[i]} className="relative"><img src={urls[i]} alt={f.name} className="aspect-video w-full object-cover" /><button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, n) => n !== i))} className="absolute top-0 right-0 size-8 bg-ink">✕</button></li>)}</ul>}
      <label htmlFor="rf-link" className="meta mt-4 mb-2 block">YOUTUBE LINK <span className="text-muted">optional</span></label><input id="rf-link" type="url" value={link} onChange={(e) => setLink(e.target.value)} className={inputClass} />
      {run.isError && <p role="alert" className="mt-4 border border-bad/60 p-3">{run.error.message}</p>}
      <Button type="submit" variant="solid" className="mt-3" disabled={run.isPending || (!files.length && !link.trim())}>{run.isPending ? 'Looking…' : 'Break it down'}</Button>
    </form>
  )
}
