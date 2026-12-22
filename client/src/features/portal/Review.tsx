import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Failed, Loading, toast, toastError } from '@/components/ui/feedback'
import { CommentList } from '@/features/review/CommentList'
import { ReviewPlayer, type PlayerHandle, type Tool } from '@/features/review/ReviewPlayer'
import { api } from '@/lib/api'
import { clock } from '@/lib/format'
import type { Annotation, ReviewComment } from '@/types/admin'
import type { ReviewVersion } from '@/types/portal'
import { VersionBadge } from './parts'

const TOOLS: [Tool, string][] = [['rect', 'Box'], ['arrow', 'Arrow'], ['freehand', 'Draw']]

export default function Review() {
  const { deliverableId } = useParams()
  return <Room key={deliverableId} id={deliverableId!} />
}

function Room({ id }: { id: string }) {
  const client = useQueryClient()
  const key = ['portal', 'review', id]
  const { data: d, error, refetch } = useQuery({ queryKey: key, queryFn: () => api.get<ReviewVersion>(`/client/deliverables/${id}`), staleTime: 0 })
  const player = useRef<PlayerHandle>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const [active, setActive] = useState<string>()
  const [time, setTime] = useState(0)
  const [body, setBody] = useState('')
  const [tool, setTool] = useState<Tool | null>(null)
  const [draft, setDraft] = useState<Annotation | null>(null)
  const [asking, setAsking] = useState<'approve' | 'request-changes' | null>(null)
  const [options, setOptions] = useState<string[] | null>(null)
  const refresh = () => { void client.invalidateQueries({ queryKey: key }); void client.invalidateQueries({ queryKey: ['portal', 'project'] }); void client.invalidateQueries({ queryKey: ['portal', 'projects'] }) }

  const post = useMutation({
    mutationFn: (text: string) => api.post<ReviewComment>('/client/comments', { deliverableId: id, timecodeSeconds: player.current?.time() ?? time, body: text, ...(draft && { annotation: draft }) }),
    onSuccess: (c) => { setBody(''); setDraft(null); setTool(null); setOptions(null); setActive(c._id); toast(`Comment added at ${c.timecodeDisplay}`); refresh() }, onError: toastError,
  })
  // A note like "make it punchier" is hard to act on, so the client is offered concrete versions to choose from.
  const check = useMutation({
    mutationFn: (text: string) => api.post<{ options: string[] }>('/client/comments/clarify', { deliverableId: id, body: text, timecodeSeconds: player.current?.time() ?? time }).catch(() => ({ options: [] })),
    onSuccess: (r, text) => { if (r.options.length) setOptions(r.options); else post.mutate(text) },
  })
  const status = useMutation({ mutationFn: ({ c, s }: { c: string; s: string }) => api.patch(`/client/comments/${c}`, { status: s }), onSuccess: refresh, onError: toastError })
  const remove = useMutation({ mutationFn: (c: string) => api.delete(`/client/comments/${c}`), onSuccess: () => { toast('Comment deleted'); refresh() }, onError: toastError })
  const decide = useMutation({ mutationFn: (what: string) => api.post(`/client/deliverables/${id}/${what}`), onSuccess: (_r, what) => { toast(what === 'approve' ? 'Approved. Thank you' : 'Sent. We are on it'); setAsking(null); refresh() }, onError: (e) => { setAsking(null); toastError(e) } })
  const pick = useCallback((c: ReviewComment) => { setActive(c._id); setDraft(null); setTool(null); player.current?.seek(c.timecodeSeconds) }, [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'c' && !e.metaKey && !e.ctrlKey && !(e.target as HTMLElement).closest('input, textarea, select')) { e.preventDefault(); player.current?.pause(); composer.current?.focus() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!d) return <Loading />
  const locked = d.status === 'approved'
  const open = d.comments.filter((c) => c.status === 'open').length
  const { revisionsUsed: used, revisionsIncluded: included } = d.project
  const busy = post.isPending || check.isPending
  return (
    <>
      <Link to={`/portal/projects/${d.project._id}`} className="inline-flex h-10 items-center text-muted hover:text-paper">◄ {d.project.title}</Link>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl leading-8 font-bold">{d.label}</h1><VersionBadge status={d.status} />
        {d.versions.length > 1 && <nav aria-label="Versions" className="flex flex-wrap sm:ml-auto">{[...d.versions].reverse().map((v) => <Link key={v._id} to={`/portal/projects/${d.project._id}/review/${v._id}`} aria-current={v._id === id ? 'page' : undefined} className={`flex min-h-10 items-center gap-2 border border-line px-4 ${v._id === id ? 'bg-paper font-semibold text-ink' : 'hover:bg-panel'}`}>v{v.version}{v.status === 'approved' && <span className={`meta ${v._id === id ? '' : 'text-scope'}`}>approved</span>}</Link>)}</nav>}
      </div>
      {(d.changeSummary || d.notesFromTeam) && <div className="mb-4 border-l-2 border-muted pl-4">{d.notesFromTeam && <p className="whitespace-pre-line">{d.notesFromTeam}</p>}{d.changeSummary && <p className="whitespace-pre-line"><b>What changed:</b> {d.changeSummary}</p>}</div>}
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid min-w-0 gap-4">
          <ReviewPlayer handle={player} media={d.media} title={`${d.project.title}, ${d.label}`} comments={d.comments} activeId={active} onPick={pick} onTime={setTime} tool={tool} draft={draft} onDraft={setDraft} />
          {locked ? <p className="border border-scope/60 p-4">You approved this version. Comments are closed. {d.download.allowed ? <Link to={`/portal/projects/${d.project._id}`} className="underline underline-offset-4">Download the files</Link> : `${d.download.reason}.`}</p> : (
            <form className="border border-line bg-panel p-4" onSubmit={(e) => { e.preventDefault(); if (body.trim()) { player.current?.pause(); if (options || draft) post.mutate(body.trim()); else check.mutate(body.trim()) } }}>
              <label htmlFor="rv-body" className="mb-2 flex items-center justify-between"><span className="font-semibold">Comment at <span className="meta text-[13px]">{clock(time)}</span></span></label>
              <textarea ref={composer} id="rv-body" rows={3} maxLength={2000} placeholder="What should change here?" value={body} onFocus={() => player.current?.pause()} onChange={(e) => { setBody(e.target.value); setOptions(null) }} className={inputClass} />
              {options && <div className="mt-3 border border-warn/60 p-3"><p className="mb-2">To get this right the first time, did you mean one of these?</p><div className="grid gap-2">{options.map((o) => <button key={o} type="button" disabled={busy} onClick={() => post.mutate(o)} className="min-h-11 border border-line px-3 py-2 text-left hover:border-paper">{o}</button>)}</div></div>}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Mark the frame" className="flex">{TOOLS.map(([t, l]) => <button key={t} type="button" aria-pressed={tool === t} onClick={() => { player.current?.pause(); setTool(tool === t ? null : t); if (tool === t) setDraft(null) }} className="min-h-11 border border-line px-3 hover:bg-line aria-pressed:bg-paper aria-pressed:text-ink">{l}</button>)}</div>
                {draft && <Button variant="ghost" onClick={() => setDraft(null)}>Clear mark</Button>}
                <Button type="submit" variant="solid" className="ml-auto" disabled={!body.trim() || busy}>{busy ? 'Adding…' : options ? 'Keep my words' : 'Add comment'}</Button>
              </div>
              {tool && !draft && <p className="mt-2 text-muted">Now draw on the video.</p>}
            </form>
          )}
          {d.status === 'in-review' && (asking ? (
            <div role="alertdialog" aria-label="Please confirm" className="border border-paper p-4">
              {asking === 'approve' ? <p>Approve {d.label} as final? Comments will close{open ? `, and ${open} open comment${open > 1 ? 's' : ''} will not be worked on` : ''}.</p> : <p>Send {open} comment{open === 1 ? '' : 's'} to us? This uses revision {used + 1} of {included}.{used + 1 > included && <b className="text-warn"> That is more than your package includes, so it may cost extra. We will agree it with you first.</b>}</p>}
              <div className="mt-3 flex flex-wrap gap-2"><Button variant="primary" autoFocus disabled={decide.isPending} onClick={() => decide.mutate(asking)}>{asking === 'approve' ? 'Yes, approve' : 'Yes, send'}</Button><Button variant="ghost" onClick={() => setAsking(null)}>Not yet</Button></div>
            </div>
          ) : <div className="grid gap-2 sm:grid-cols-2"><Button variant="solid" className="min-h-12" onClick={() => setAsking('approve')}>Approve</Button><Button className="min-h-12" disabled={!open} onClick={() => setAsking('request-changes')}>{open ? `Request changes (${open})` : 'Add a comment to request changes'}</Button></div>)}
          {d.status === 'changes-requested' && <p className="border border-line p-4">Your changes are with us. The next version will appear here and we will email you.</p>}
        </div>
        <CommentList comments={d.comments} activeId={active} onPick={pick} empty="No comments yet. Pause where something should change and type." {...(!locked && {
          onStatus: (c: string, s: string) => status.mutate({ c, s }), onReply: (c: string, text: string) => api.post(`/client/comments/${c}/replies`, { body: text }).then(refresh, (e) => { toastError(e); throw e }),
          extra: (c: ReviewComment) => c.authorType === 'client' && c.replies.length === 0 && <Button variant="ghost" onClick={() => remove.mutate(c._id)}>Delete</Button>,
        })} />
      </div>
    </>
  )
}
