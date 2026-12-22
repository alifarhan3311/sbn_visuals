import { useEffect, useRef, useState, type ReactNode } from 'react'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { dateTime } from '@/lib/format'
import type { ReviewComment } from '@/types/admin'

interface Props {
  comments: ReviewComment[]; activeId?: string; onPick: (c: ReviewComment) => void; onReply?: (id: string, body: string) => Promise<unknown>; onStatus?: (id: string, status: 'open' | 'resolved') => void
  extra?: (c: ReviewComment) => ReactNode; empty: string
}

/** Comments in timecode order, each with its thread. */
export function CommentList({ comments, activeId, onPick, onReply, onStatus, extra, empty }: Props) {
  const [openOnly, setOpenOnly] = useState(false)
  const shown = openOnly ? comments.filter((c) => c.status === 'open') : comments
  const open = comments.filter((c) => c.status === 'open').length
  return (
    <section aria-label="Comments" className="border border-line bg-panel">
      <header className="flex min-h-12 items-center justify-between border-b border-line px-4"><h2 className="font-semibold">Comments <span className="meta ml-1 text-muted">{open} open of {comments.length}</span></h2><label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} className="accent-scope" />Open only</label></header>
      {shown.length === 0 && <p className="p-6 text-center text-muted">{comments.length ? 'Nothing open. All comments are resolved.' : empty}</p>}
      <ul>{shown.map((c) => <Item key={c._id} comment={c} active={c._id === activeId} onPick={onPick} onReply={onReply} onStatus={onStatus} extra={extra} />)}</ul>
    </section>
  )
}

function Item({ comment: c, active, onPick, onReply, onStatus, extra }: Omit<Props, 'comments' | 'activeId' | 'empty'> & { comment: ReviewComment; active: boolean }) {
  const row = useRef<HTMLLIElement>(null)
  const [reply, setReply] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (active) row.current?.scrollIntoView({ block: 'nearest' }) }, [active])
  const send = async () => { setBusy(true); try { await onReply!(c._id, reply!.trim()); setReply(null) } finally { setBusy(false) } }
  return (
    <li ref={row} className={`border-b border-line p-4 last:border-0 ${active ? 'bg-line/60' : ''}`}>
      <button type="button" onClick={() => onPick(c)} className="block w-full text-left">
        <span className="meta flex flex-wrap items-center gap-x-3"><span className="bg-ink px-2 py-1 text-[13px]">{c.timecodeDisplay}</span><span>{c.authorName}{c.authorType === 'team' && ', SBN'}</span>{c.annotation && <span className="text-warn">marked</span>}{c.status === 'resolved' && <span className="text-scope">resolved</span>}</span>
        <span className={`mt-2 block break-words whitespace-pre-line ${c.status === 'resolved' ? 'text-muted' : ''}`}>{c.body}</span>
      </button>
      {c.replies.length > 0 && <ul className="mt-3 grid gap-3 border-l border-muted/50 pl-3">{c.replies.map((r) => <li key={r._id ?? r.createdAt}><p className="meta text-muted">{r.authorName}{r.authorType === 'team' && ', SBN'} · {dateTime(r.createdAt)}</p><p className="break-words whitespace-pre-line">{r.body}</p></li>)}</ul>}
      {reply !== null ? (
        <form className="mt-3" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) void send().catch(() => {}) }}>
          <textarea autoFocus aria-label={`Reply to ${c.authorName}`} rows={2} value={reply} onChange={(e) => setReply(e.target.value)} className={inputClass} />
          <div className="mt-2 flex gap-2"><Button type="submit" variant="solid" disabled={busy || !reply.trim()}>Reply</Button><Button variant="ghost" onClick={() => setReply(null)}>Cancel</Button></div>
        </form>
      ) : (
        <div className="mt-1 -ml-4 flex flex-wrap">
          {onReply && <Button variant="ghost" onClick={() => setReply('')}>Reply</Button>}
          {onStatus && <Button variant="ghost" onClick={() => onStatus(c._id, c.status === 'open' ? 'resolved' : 'open')}>{c.status === 'open' ? 'Resolve' : 'Reopen'}</Button>}
          {extra?.(c)}
        </div>
      )}
    </li>
  )
}
