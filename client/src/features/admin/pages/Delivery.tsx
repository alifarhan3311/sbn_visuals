import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button, buttonClass } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { dateTime, shortDate } from '@/lib/format'
import { STAGES, type ClientProject, type Deliverable, type Message } from '@/types/admin'
import { useAi } from '../ai'
import { inputClass } from '../Form'
import { Progress, useUploader } from '../MediaPicker'
import { Editor } from '../ResourcePage'
import { clientProjects } from '../resources'
import { Empty, Failed, Loading, PageHead, Panel, Status, toast, toastError } from '../ui'

interface Workspace { project: ClientProject; deliverables: Deliverable[]; messages: Message[] }

export default function Delivery() {
  const { id } = useParams()
  const client = useQueryClient()
  const key = ['admin', 'workspace', id]
  const { data, error, refetch } = useQuery({ queryKey: key, queryFn: () => api.get<Workspace>(`/admin/client-projects/${id}/workspace`) })
  const refresh = () => { void client.invalidateQueries({ queryKey: key }); void client.invalidateQueries({ queryKey: ['admin', 'client-projects'] }) }
  const [editing, setEditing] = useState(false)
  const [target, setTarget] = useState<string | null>(null)
  const stage = useMutation({ mutationFn: (s: string) => api.post(`/admin/client-projects/${id}/stage`, { stage: s }), onSuccess: () => { toast('Stage changed'); setTarget(null); refresh() }, onError: toastError })
  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!data) return <Loading />
  const { project: p, deliverables, messages } = data
  const over = p.revisionsUsed > p.revisionsIncluded
  const at = STAGES.findIndex(([s]) => s === p.stage)
  return (
    <>
      <PageHead title={p.title}><Link to={`/admin/clients?open=${p.clientId?._id}`} className="underline underline-offset-4">{p.clientId?.company || p.clientId?.name}</Link><Button onClick={() => setEditing(true)}>Edit details</Button></PageHead>
      {!p.clientId?.portalEnabled && <p className="mb-4 border border-warn/60 p-3">This client cannot see anything yet. Open the client and send the portal invite.</p>}
      {over && <p role="alert" className="mb-4 border border-bad p-3 text-bad">Revisions exceeded: {p.revisionsUsed} used, {p.revisionsIncluded} included. Agree an extra charge before the next round.</p>}
      <ol className="mb-4 grid grid-cols-3 border border-line sm:grid-cols-6">
        {STAGES.map(([s, label], i) => <li key={s} className="border-line not-last:border-r"><button type="button" aria-current={i === at ? 'step' : undefined} disabled={i === at || stage.isPending} onClick={() => setTarget(s)} className={`h-full w-full px-3 py-3 text-left disabled:cursor-default ${i === at ? 'bg-paper text-ink' : i < at ? 'bg-panel' : 'text-muted hover:bg-panel'}`}><span className="block font-semibold">{label}</span><span className="meta">{shortDate(p.stageHistory.filter((h) => h.stage === s).at(-1)?.enteredAt)}</span></button></li>)}
      </ol>
      {target && <div className="mb-4 flex flex-wrap items-center gap-2 border border-muted p-3"><p className="mr-auto">Move to {STAGES.find(([s]) => s === target)![1]}?{p.clientId?.portalEnabled && ' The client gets an email.'}</p><Button variant="solid" disabled={stage.isPending} onClick={() => stage.mutate(target)}>Move</Button><Button variant="ghost" onClick={() => setTarget(null)}>Cancel</Button></div>}
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-4">
          <Upload project={p} next={(deliverables[0]?.version ?? 0) + 1} refresh={refresh} />
          {deliverables.map((d, i) => <Version key={d._id} d={d} previous={deliverables[i + 1]} refresh={refresh} />)}
          {!deliverables.length && <Panel><Empty>No versions yet. Upload the first cut above.</Empty></Panel>}
        </div>
        <div className="grid gap-4">
          <Panel title="Details"><dl className="grid grid-cols-[8rem_1fr] gap-y-2"><dt className="text-muted">Delivery</dt><dd>{shortDate(p.expectedDeliveryAt)}</dd><dt className="text-muted">Revisions</dt><dd className={over ? 'text-bad' : ''}>{p.revisionsUsed} of {p.revisionsIncluded} used</dd><dt className="text-muted">Portal says</dt><dd>{p.statusSummary?.text}</dd><dt className="text-muted">Terms</dt><dd>{p.contract?.acceptedAt ? `Accepted ${shortDate(p.contract.acceptedAt)} by ${p.contract.acceptedByEmail}` : p.contract?.terms ? 'Waiting for the client' : 'None added'}</dd><dt className="text-muted">Last seen</dt><dd>{dateTime(p.clientId?.lastSeenAt)}</dd></dl><StatusLine project={p} refresh={refresh} /></Panel>
          <Panel title="Files from the client">{p.assets.length ? <ul>{p.assets.map((a) => <li key={a._id} className="border-b border-line py-2 last:border-0"><a href={a.url} target="_blank" rel="noreferrer" className="break-all underline underline-offset-4">{a.originalName ?? 'File'}</a></li>)}</ul> : <Empty>Nothing uploaded yet.</Empty>}</Panel>
          {p.upsells.some((u) => u.requestedAt) && <Panel title="Quote requests">{p.upsells.filter((u) => u.requestedAt).map((u) => <p key={u.name}>{u.name}, {shortDate(u.requestedAt)}</p>)}</Panel>}
          <Messages id={p._id} messages={messages} refresh={refresh} />
        </div>
      </div>
      {editing && <Editor resource={{ ...clientProjects, actions: undefined }} row={p as any} onClose={() => setEditing(false)} refresh={refresh} />}
    </>
  )
}

function StatusLine({ project, refresh }: { project: ClientProject; refresh: () => void }) {
  const ai = useAi()
  const run = useMutation({ mutationFn: () => api.post(`/admin/client-projects/${project._id}/status-summary`), onSuccess: () => { toast('Status line rewritten'); refresh() }, onError: toastError })
  return ai ? <Button className="mt-3" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Writing…' : 'Rewrite status line'}</Button> : null
}

function Upload({ project, next, refresh }: { project: ClientProject; next: number; refresh: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const { upload, progress } = useUploader('private')
  const [media, setMedia] = useState<{ _id: string; originalName?: string } | null>(null)
  const [notes, setNotes] = useState('')
  const [label, setLabel] = useState('')
  const save = useMutation({ mutationFn: () => api.post('/admin/deliverables', { clientProjectId: project._id, media: media!._id, notesFromTeam: notes || undefined, label: label || undefined }), onSuccess: () => { toast(`Version ${next} is in the review room`); setMedia(null); setNotes(''); setLabel(''); refresh() }, onError: toastError })
  return (
    <Panel title={`Upload version ${next}`}>
      <input ref={input} type="file" accept="video/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload([f]).then(([m]) => m && setMedia(m)); e.target.value = '' }} />
      <div className="flex flex-wrap items-center gap-3"><Button variant={media ? 'outline' : 'solid'} onClick={() => input.current?.click()}>{media ? 'Change video' : 'Choose video'}</Button><span className="truncate text-muted">{media?.originalName ?? 'The client is told as soon as you publish.'}</span></div>
      <Progress progress={progress} />
      {media && <div className="mt-4 grid gap-2"><input aria-label="Label" placeholder={`Label, blank for v${next}`} value={label} onChange={(e) => setLabel(e.target.value)} className={inputClass} /><textarea aria-label="Notes for the client" placeholder="Notes for the client" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} /><Button variant="primary" className="justify-self-start" disabled={save.isPending} onClick={() => save.mutate()}>Publish to client</Button></div>}
    </Panel>
  )
}

function Version({ d, previous, refresh }: { d: Deliverable; previous?: Deliverable; refresh: () => void }) {
  const ai = useAi()
  const [summary, setSummary] = useState(d.changeSummary?.text ?? '')
  const file = useRef<HTMLInputElement>(null)
  const [lang, setLang] = useState<'en' | 'ur'>('en')
  const patch = useMutation({ mutationFn: (body: object) => api.patch(`/admin/deliverables/${d._id}`, body), onSuccess: () => { toast('Saved'); refresh() }, onError: toastError })
  const saveSrt = useMutation({ mutationFn: (srt: string) => api.put(`/admin/deliverables/${d._id}/subtitles`, { lang, srt }), onSuccess: () => { toast('Subtitles saved'); refresh() }, onError: toastError })
  const run = useMutation({ mutationFn: (what: string) => api.post<any>(`/admin/deliverables/${d._id}/${what}`), onSuccess: (r, what) => { if (what === 'change-summary') setSummary(r.text); toast(what === 'change-summary' ? 'Draft ready. Check it, then save' : 'Done'); refresh() }, onError: toastError })
  return (
    <Panel title={`${d.label}${d.label === `v${d.version}` ? '' : ` (v${d.version})`}`} actions={<><Status value={d.status} /><Link to={`/admin/review?deliverable=${d._id}`} className={buttonClass('ghost')}>{d.comments.open} open comments</Link></>}>
      <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
        {d.media?.url ? <video src={d.media.url} poster={d.media.posterUrl} controls preload="metadata" className="aspect-video w-full bg-ink" /> : <div className="hatch aspect-video" />}
        <div className="grid content-start gap-3">
          {d.notesFromTeam && <p className="whitespace-pre-line">{d.notesFromTeam}</p>}
          <p className="meta text-muted">{d.approvedAt ? `Approved ${dateTime(d.approvedAt)} by ${d.approvedByEmail}` : `Uploaded ${dateTime(d.createdAt)}`}</p>
          <label className="flex min-h-10 cursor-pointer items-center gap-3"><input type="checkbox" checked={d.downloadEnabled} onChange={(e) => patch.mutate({ downloadEnabled: e.target.checked })} className="size-4 accent-scope" />Client can download<span className="text-sm text-muted">after approval and payment</span></label>
        </div>
      </div>
      {previous && <div className="mt-4"><label className="meta mb-2 block" htmlFor={`cs-${d._id}`}>What changed since {previous.label}</label><textarea id={`cs-${d._id}`} rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} className={inputClass} /><div className="mt-2 flex gap-2"><Button disabled={summary === (d.changeSummary?.text ?? '')} onClick={() => patch.mutate({ changeSummary: { text: summary } })}>Save summary</Button>{ai && <Button variant="ghost" disabled={run.isPending} onClick={() => run.mutate('change-summary')}>Draft with AI</Button>}</div></div>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <span className="meta">Subtitles: {d.subtitles.filter((s) => s.srt).map((s) => (s.lang === 'en' ? 'English' : 'Urdu')).join(', ') || 'none'}</span>
        <input ref={file} type="file" accept=".srt" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then((t) => saveSrt.mutate(t)); e.target.value = '' }} />
        <Button variant="ghost" onClick={() => { setLang('en'); file.current?.click() }}>Add English SRT</Button><Button variant="ghost" onClick={() => { setLang('ur'); file.current?.click() }}>Add Urdu SRT</Button>
        {ai && <><Button variant="ghost" disabled={run.isPending} onClick={() => run.mutate('subtitles')}>Generate subtitles</Button><Button variant="ghost" disabled={run.isPending} onClick={() => run.mutate('cutdowns')}>Suggest cutdowns</Button></>}
      </div>
      {d.cutdowns && d.cutdowns.length > 0 && <ul className="mt-2 grid gap-2">{d.cutdowns.map((c) => <li key={c.label}><span className="meta mr-2">{Math.round(c.startSeconds)}s to {Math.round(c.endSeconds)}s</span>{c.label}. <span className="text-muted">{c.reason}</span></li>)}</ul>}
    </Panel>
  )
}

function Messages({ id, messages, refresh }: { id: string; messages: Message[]; refresh: () => void }) {
  const [body, setBody] = useState('')
  const send = useMutation({ mutationFn: () => api.post(`/admin/client-projects/${id}/messages`, { body }), onSuccess: () => { setBody(''); refresh() }, onError: toastError })
  return (
    <Panel title="Messages">
      <div className="max-h-80 overflow-y-auto">{messages.length ? messages.map((m) => <div key={m._id} className={`mb-3 border-l-2 pl-3 ${m.authorType === 'team' ? 'border-line' : 'border-scope'}`}><p className="meta text-muted">{m.authorName} · {dateTime(m.createdAt)}</p><p className="break-words whitespace-pre-line">{m.body}</p></div>) : <Empty>No messages yet.</Empty>}</div>
      <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) send.mutate() }}><textarea aria-label="Message" rows={3} value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} /><Button type="submit" className="justify-self-start" disabled={!body.trim() || send.isPending}>Send</Button></form>
    </Panel>
  )
}
