import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, buttonClass } from '@/components/ui/Button'
import { CommentList } from '@/features/review/CommentList'
import { ReviewPlayer, type PlayerHandle } from '@/features/review/ReviewPlayer'
import { api, query } from '@/lib/api'
import { dateTime } from '@/lib/format'
import type { Deliverable, ReviewComment } from '@/types/admin'
import { useAi } from '../ai'
import { Empty, Failed, Loading, PageHead, Panel, Status, toast, toastError } from '../ui'

interface Tasks { summary: string; groups: { group: string; tasks: { task: string; priority: 'high' | 'medium' | 'low'; timecodeSeconds: number; commentIds: string[] }[] }[] }

export default function Review() {
  const [params, setParams] = useSearchParams()
  const deliverable = params.get('deliverable')
  return deliverable ? <Room id={deliverable} back={() => setParams({})} /> : <Inbox open={(id, comment) => setParams({ deliverable: id, comment })} />
}

function Inbox({ open }: { open: (deliverable: string, comment: string) => void }) {
  const [status, setStatus] = useState('open')
  const { data, error } = useQuery({ queryKey: ['admin', 'comments', status], queryFn: () => api.get<ReviewComment[]>(`/admin/comments${query({ status })}`) })
  return (
    <>
      <PageHead title="Review inbox"><div role="group" aria-label="Filter" className="flex">{[['open', 'Open'], ['resolved', 'Resolved'], ['', 'All']].map(([v, l]) => <Button key={v} aria-pressed={status === v} variant={status === v ? 'solid' : 'outline'} onClick={() => setStatus(v!)}>{l}</Button>)}</div></PageHead>
      {error && <Failed error={error} />}
      {!data && !error && <Loading />}
      {data?.length === 0 && <Empty>{status === 'open' ? 'No open comments.' : 'No comments here.'}</Empty>}
      {data && data.length > 0 && <ul className="border border-line">{data.map((c) => (
        <li key={c._id} className="border-b border-line last:border-0"><button type="button" disabled={!c.deliverable} onClick={() => open(c.deliverable!._id, c._id)} className="grid w-full gap-x-6 gap-y-1 px-4 py-3 text-left hover:bg-panel md:grid-cols-[14rem_5rem_1fr_9rem_6rem]">
          <span className="truncate font-semibold">{c.deliverable?.clientProjectId?.title ?? 'Deleted project'} <span className="font-normal text-muted">{c.deliverable?.label}</span></span><span className="meta self-center">{c.timecodeDisplay}</span><span className="line-clamp-2">{c.body}{c.replies.length > 0 && <span className="text-muted"> ({c.replies.length} replies)</span>}</span><span className="meta self-center text-muted">{dateTime(c.createdAt)}</span><Status value={c.status} />
        </button></li>
      ))}</ul>}
    </>
  )
}

function Room({ id, back }: { id: string; back: () => void }) {
  const client = useQueryClient()
  const ai = useAi()
  const [params] = useSearchParams()
  const player = useRef<PlayerHandle>(null)
  const [active, setActive] = useState<string | undefined>(params.get('comment') ?? undefined)
  const key = ['admin', 'comments', 'deliverable', id]
  const comments = useQuery({ queryKey: key, queryFn: () => api.get<ReviewComment[]>(`/admin/comments?deliverableId=${id}`) })
  const version = useQuery({ queryKey: ['admin', 'deliverable', id], queryFn: () => api.get<Deliverable & { project: { _id: string; title: string } }>(`/admin/deliverables/${id}`) })
  const refresh = () => void client.invalidateQueries({ queryKey: ['admin', 'comments'] })
  const status = useMutation({ mutationFn: ({ c, s }: { c: string; s: string }) => api.patch(`/admin/comments/${c}`, { status: s }), onSuccess: refresh, onError: toastError })
  const tasks = useMutation({ mutationFn: () => api.post<Tasks>(`/admin/review/${id}/tasks`), onSuccess: refresh, onError: toastError })
  const pick = useCallback((c: ReviewComment) => { setActive(c._id); player.current?.seek(c.timecodeSeconds) }, [])
  if (version.error || comments.error) return <Failed error={version.error ?? comments.error} />
  if (!version.data || !comments.data) return <Loading />
  const v = version.data
  const text = tasks.data?.groups.map((g) => `${g.group.toUpperCase()}\n${g.tasks.map((t) => `- [${t.priority}] ${t.task}`).join('\n')}`).join('\n\n') ?? ''
  return (
    <>
      <PageHead title={`${v.project?.title ?? 'Review'} ${v.label}`}><Status value={v.status} />{v.project && <Link to={`/admin/delivery/${v.project._id}`} className={buttonClass('outline')}>Workspace</Link>}<Button onClick={back}>All comments</Button></PageHead>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_400px]">
        <div className="grid gap-4">
          <ReviewPlayer handle={player} media={v.media} title={v.label} comments={comments.data} activeId={active} onPick={pick} />
          {ai && comments.data.length > 0 && <Panel title="AI task list" actions={<>{text && <Button variant="ghost" onClick={() => void navigator.clipboard.writeText(text).then(() => toast('Copied'))}>Copy</Button>}<Button disabled={tasks.isPending} onClick={() => tasks.mutate()}>{tasks.isPending ? 'Sorting…' : tasks.data ? 'Redo' : 'Make task list'}</Button></>}>
            {tasks.data ? <><p className="mb-4">{tasks.data.summary}</p>{tasks.data.groups.map((g) => <div key={g.group} className="mb-4"><h3 className="mb-1 font-semibold capitalize">{g.group}</h3>{g.tasks.map((t) => <button key={t.task} type="button" onClick={() => player.current?.seek(t.timecodeSeconds)} className="flex w-full gap-3 py-1.5 text-left hover:bg-line"><Status value={t.priority} /><span>{t.task}</span></button>)}</div>)}</> : <p className="text-muted">Sorts the open comments into color, audio, cut and graphics, with priorities.</p>}
          </Panel>}
        </div>
        <CommentList comments={comments.data} activeId={active} onPick={pick} empty="The client has not commented yet." onStatus={(c, s) => status.mutate({ c, s })}
          onReply={(c, body) => api.post(`/admin/comments/${c}/replies`, { body }).then(() => { toast('Reply sent'); refresh() }, (e) => { toastError(e); throw e })} />
      </div>
    </>
  )
}
