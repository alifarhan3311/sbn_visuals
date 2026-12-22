import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { inputClass } from '@/components/forms/Field'
import { Button, buttonClass } from '@/components/ui/Button'
import { Failed, Loading, toast, toastError } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import { dateTime, pkr, shortDate } from '@/lib/format'
import { uploadFile } from '@/lib/upload'
import type { Message } from '@/types/admin'
import type { PortalProject, VersionCard } from '@/types/portal'
import { days, StageTracker, VersionBadge } from './parts'

const Block = ({ title, children }: { title: string; children: ReactNode }) => <section className="border-t border-line py-6"><h2 className="mb-4 text-xl leading-7 font-bold">{title}</h2>{children}</section>

export default function Project() {
  const { id } = useParams()
  const client = useQueryClient()
  const key = ['portal', 'project', id]
  const { data: p, error, refetch } = useQuery({ queryKey: key, queryFn: () => api.get<PortalProject>(`/client/projects/${id}`), refetchOnWindowFocus: true })
  const refresh = () => void client.invalidateQueries({ queryKey: key })
  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!p) return <Loading />
  const latest = p.deliverables[0]
  return (
    <>
      <Link to="/portal" className="inline-flex h-10 items-center text-muted hover:text-paper">◄ All projects</Link>
      <h1 className="text-3xl leading-10 font-bold tracking-tight">{p.title}</h1>
      <p className="mt-1 text-lg">{p.status}</p>
      <div className="my-6"><StageTracker stage={p.stage} /></div>
      <dl className="mb-6 flex flex-wrap gap-x-10 gap-y-3"><div><dt className="text-muted">Delivery</dt><dd className="font-semibold">{p.expectedDeliveryAt ? shortDate(p.expectedDeliveryAt) : 'Not set yet'}</dd></div><div><dt className="text-muted">Revisions</dt><dd className="font-semibold">{p.revisionsUsed} of {p.revisionsIncluded} used</dd></div></dl>
      {p.revisionsUsed > p.revisionsIncluded && <p className="mb-6 border border-warn/60 p-4">You have used more rounds than your package includes. We will agree any extra cost with you first.</p>}
      {latest?.status === 'in-review' && <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border border-paper p-5"><p><span className="block text-xl leading-7 font-bold">{latest.label} is ready to watch</span>Leave comments on the exact moment, or approve it.</p><Link to={`/portal/projects/${p._id}/review/${latest._id}`} className={buttonClass('primary')}>Watch and review</Link></div>}
      <div className="grid gap-x-12 lg:grid-cols-[1.4fr_1fr]">
        <div>
          {p.deliverables.length > 0 && <Block title="Versions"><ul className="grid gap-4">{p.deliverables.map((d) => <Version key={d._id} d={d} project={p._id} />)}</ul></Block>}
          {p.contract && <Contract project={p} refresh={refresh} />}
          {p.upsells.length > 0 && <Upsells project={p} refresh={refresh} />}
          <Assets project={p} refresh={refresh} />
        </div>
        <div>
          <Block title="Shoot days">{p.bookings.length ? <ul className="grid gap-4">{p.bookings.map((b) => <li key={b._id}><p className="font-semibold">{days(b)}</p><p>{b.title}{b.location && `, ${b.location}`}</p><p className="text-muted">{b.status === 'tentative' ? 'Not confirmed yet' : b.status === 'completed' ? 'Done' : 'Confirmed'}{b.crew.length > 0 && `. Crew: ${b.crew.join(', ')}`}</p>{b.callSheet && <details className="mt-1"><summary className="inline-flex min-h-10 items-center underline underline-offset-4">Call sheet</summary><p className="border border-line bg-panel p-4 whitespace-pre-line">{b.callSheet}</p></details>}</li>)}</ul> : <p className="text-muted">No shoot days are booked yet.</p>}</Block>
          <Messages id={p._id} />
        </div>
      </div>
    </>
  )
}

const SIZES = [['original', 'Original'], ['4k', '4K'], ['1080', '1080p'], ['vertical', 'Vertical']] as const
function Version({ d, project }: { d: VersionCard; project: string }) {
  const get = useMutation({ mutationFn: (variant: string) => api.get<{ url: string }>(`/client/deliverables/${d._id}/download?variant=${variant}`), onSuccess: ({ url }) => { window.location.assign(url) }, onError: toastError })
  return (
    <li className="border border-line bg-panel p-4">
      <div className="flex items-center justify-between gap-4"><Link to={`/portal/projects/${project}/review/${d._id}`} className="flex min-h-10 items-center text-lg font-semibold underline underline-offset-4">{d.label}</Link><VersionBadge status={d.status} /></div>
      <p className="text-sm text-muted">Shared {shortDate(d.createdAt)}</p>
      {d.changeSummary && <p className="mt-2 whitespace-pre-line">{d.changeSummary}</p>}
      {d.download.allowed ? <div className="mt-3"><p className="mb-2 font-semibold">Download</p><div className="flex flex-wrap gap-2">{SIZES.map(([v, l]) => <Button key={v} disabled={get.isPending} onClick={() => get.mutate(v)}>{l}</Button>)}{d.burnedIn.map((s) => <Button key={s} disabled={get.isPending} onClick={() => get.mutate(`burned-${s}`)}>With {s === 'en' ? 'English' : 'Urdu'} subtitles</Button>)}{d.subtitles.map((s) => <a key={s} className={buttonClass('ghost')} href={`${api.base}/client/deliverables/${d._id}/subtitles/${s}`} download>{s === 'en' ? 'English' : 'Urdu'} subtitle file</a>)}</div></div> : d.status === 'approved' && <p className="mt-3 text-muted">{d.download.reason}.</p>}
    </li>
  )
}

function Contract({ project, refresh }: { project: PortalProject; refresh: () => void }) {
  const [ticked, setTicked] = useState(false)
  const c = project.contract!
  const accept = useMutation({ mutationFn: () => api.post(`/client/projects/${project._id}/contract/accept`, { accept: true, terms: c.terms }), onSuccess: () => { toast('Terms accepted'); refresh() }, onError: toastError })
  return (
    <Block title="Scope and terms">
      <div tabIndex={0} role="region" aria-label="Terms" className="max-h-72 overflow-y-auto border border-line bg-panel p-4 whitespace-pre-line">{c.terms}</div>
      {c.acceptedAt ? <p className="mt-3 text-scope">Accepted on {dateTime(c.acceptedAt)} by {c.acceptedByEmail}</p> : <div className="mt-3 grid gap-3"><label className="flex min-h-11 cursor-pointer items-center gap-3"><input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} className="size-5 accent-scope" />I have read and accept these terms</label><Button variant="solid" className="justify-self-start" disabled={!ticked || accept.isPending} onClick={() => accept.mutate()}>Accept</Button><p className="text-sm text-muted">We record the time and your internet address with your acceptance.</p></div>}
    </Block>
  )
}

function Upsells({ project, refresh }: { project: PortalProject; refresh: () => void }) {
  const ask = useMutation({ mutationFn: (name: string) => api.post(`/client/projects/${project._id}/upsell`, { name }), onSuccess: () => { toast('We will send you a quote'); refresh() }, onError: toastError })
  return <Block title="More from this shoot"><ul className="grid gap-4">{project.upsells.map((u) => <li key={u.name} className="flex flex-wrap items-center justify-between gap-3"><p className="min-w-0 flex-1 basis-60"><span className="font-semibold">{u.name}</span>{u.pricePKR ? <span className="text-muted">, from {pkr(u.pricePKR)}</span> : null}{u.reason && <span className="block text-muted">{u.reason}</span>}</p>{u.requestedAt ? <span className="text-scope">Quote requested</span> : <Button disabled={ask.isPending} onClick={() => ask.mutate(u.name)}>Ask for a quote</Button>}</li>)}</ul></Block>
}

function Assets({ project, refresh }: { project: PortalProject; refresh: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<Record<string, number>>({})
  const upload = async (files: File[]) => {
    for (const file of files) {
      try {
        await uploadFile(file, { signPath: `/client/projects/${project._id}/assets/sign`, savePath: `/client/projects/${project._id}/assets`, access: 'private', onProgress: (f) => setProgress((v) => ({ ...v, [file.name]: f })) })
        toast(`${file.name} uploaded`)
      } catch (error) { toastError(error) }
      setProgress(({ [file.name]: _, ...rest }) => rest)
    }
    refresh()
  }
  return (
    <Block title="Your files">
      <p className="mb-3">Send us logos, brand guides, scripts or reference videos.</p>
      <input ref={input} type="file" multiple hidden onChange={(e) => { if (e.target.files) void upload([...e.target.files]); e.target.value = '' }} />
      <div onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void upload([...e.dataTransfer.files]) }} className="border border-dashed border-muted/60 p-4"><Button variant="solid" onClick={() => input.current?.click()}>Choose files</Button><span className="ml-3 hidden text-muted sm:inline">or drop them here</span></div>
      <ul aria-live="polite">{Object.entries(progress).map(([name, f]) => <li key={name} className="mt-3"><span className="flex justify-between"><span className="truncate">{name}</span><span className="meta">{Math.round(f * 100)}%</span></span><div className="mt-1 h-1.5 bg-line"><div className="h-full bg-scope" style={{ width: `${f * 100}%` }} /></div></li>)}</ul>
      <ul className="mt-3">{project.assets.map((a) => <li key={a._id} className="flex min-h-11 items-center justify-between gap-4 border-b border-line"><a href={a.url} target="_blank" rel="noreferrer" className="truncate underline underline-offset-4">{a.name ?? 'File'}</a>{a.bytes ? <span className="meta whitespace-nowrap text-muted">{(a.bytes / 1e6).toFixed(1)} MB</span> : null}</li>)}</ul>
    </Block>
  )
}

function Messages({ id }: { id: string }) {
  const client = useQueryClient()
  const key = ['portal', 'messages', id]
  const [body, setBody] = useState('')
  const { data } = useQuery({ queryKey: key, queryFn: () => api.get<Message[]>(`/client/messages?projectId=${id}`), refetchInterval: 30_000 })
  const send = useMutation({ mutationFn: () => api.post('/client/messages', { projectId: id, body }), onSuccess: () => { setBody(''); void client.invalidateQueries({ queryKey: key }) }, onError: toastError })
  return (
    <Block title="Messages">
      <ul className="grid max-h-96 gap-3 overflow-y-auto">{data?.map((m) => <li key={m._id} className={`border border-line p-3 ${m.authorType === 'client' ? 'ml-8 bg-line/50' : 'mr-8 bg-panel'}`}><p className="text-sm text-muted">{m.authorType === 'client' ? 'You' : `${m.authorName}, SBN`} · {dateTime(m.createdAt)}</p><p className="break-words whitespace-pre-line">{m.body}</p></li>)}</ul>
      {data?.length === 0 && <p className="text-muted">Ask anything about this project here. We reply by email too.</p>}
      <form className="mt-4 grid gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) send.mutate() }}><textarea aria-label="Your message" placeholder="Your message" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} /><Button type="submit" variant="solid" className="justify-self-start" disabled={!body.trim() || send.isPending}>{send.isPending ? 'Sending…' : 'Send'}</Button></form>
    </Block>
  )
}
