import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import type { Page } from '@/types/admin'
import { Drawer, Empty, Failed, Loading, PageHead, Panel, Status, Table } from '../ui'

const Pager = ({ page, pages, set }: { page: number; pages: number; set: (n: number) => void }) => pages > 1 ? <div className="mt-4 flex items-center gap-3"><Button disabled={page <= 1} onClick={() => set(page - 1)}>Previous</Button><span className="meta">{page} / {pages}</span><Button disabled={page >= pages} onClick={() => set(page + 1)}>Next</Button></div> : null
function useLog<T>(path: string) {
  const [page, set] = useState(1)
  const q = useQuery({ queryKey: ['admin', path, page], queryFn: () => api.get<T>(`/admin/${path}?page=${page}&limit=50`), placeholderData: (p) => p, staleTime: 0 })
  return { ...q, page, set }
}

interface Entry { _id: string; actorName?: string; action: string; model: string; docId?: string; before?: Record<string, unknown>; after?: Record<string, unknown>; createdAt: string }
/** Only the fields that differ, so a long record stays readable. */
function changes(e: Entry) {
  const skip = new Set(['updatedAt', 'createdAt', '__v', '_id', 'embedding'])
  return [...new Set([...Object.keys(e.before ?? {}), ...Object.keys(e.after ?? {})])].filter((k) => !skip.has(k) && JSON.stringify(e.before?.[k]) !== JSON.stringify(e.after?.[k]))
}
const show = (v: unknown) => (v === undefined || v === null || v === '' ? 'empty' : typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 600)

export function Audit() {
  const { data, error, page, set } = useLog<Page<Entry>>('audit')
  const [open, setOpen] = useState<Entry | null>(null)
  return (
    <>
      <PageHead title="Audit log" />
      {error && <Failed error={error} />}{!data && !error && <Loading />}
      {data && (data.items.length ? <Table label="Audit log" rows={data.items} onOpen={setOpen} columns={[{ label: 'When', render: (e) => dateTime(e.createdAt) }, { label: 'Who', render: (e) => e.actorName ?? 'System' }, { label: 'Did', render: (e) => e.action }, { label: 'What', render: (e) => e.model }, { label: 'Fields', render: (e) => <span className="line-clamp-1 text-muted">{changes(e).join(', ')}</span> }]} /> : <Empty>Nothing recorded yet.</Empty>)}
      {data && <Pager page={page} pages={data.pages} set={set} />}
      {open && <Drawer title={`${open.action} ${open.model}`} onClose={() => setOpen(null)}><p className="mb-4 text-muted">{open.actorName ?? 'System'}, {dateTime(open.createdAt)}</p><dl className="grid gap-4">{changes(open).map((k) => <div key={k}><dt className="font-semibold">{k}</dt>{open.before && <dd className="break-words text-muted">Before: {show(open.before[k])}</dd>}<dd className="break-words">After: {show(open.after?.[k])}</dd></div>)}</dl></Drawer>}
    </>
  )
}

interface Mail { _id: string; to: string; subject: string; template: string; status: string; error?: string; html?: string; createdAt: string }
export function MailLog() {
  const { data, error, page, set } = useLog<Page<Mail>>('mail-log')
  const [open, setOpen] = useState<Mail | null>(null)
  return (
    <>
      <PageHead title="Mail log" />
      {data?.items.some((m) => m.status === 'logged') && <p className="mb-4 border border-warn/60 p-3">Emails marked “logged” were not sent, because no mail provider is set up on the server.</p>}
      {error && <Failed error={error} />}{!data && !error && <Loading />}
      {data && (data.items.length ? <Table label="Mail log" rows={data.items} onOpen={setOpen} columns={[{ label: 'Subject', render: (m) => m.subject }, { label: 'To', render: (m) => m.to }, { label: 'When', render: (m) => dateTime(m.createdAt) }, { label: 'Status', render: (m) => <Status value={m.status} /> }]} /> : <Empty>No emails yet.</Empty>)}
      {data && <Pager page={page} pages={data.pages} set={set} />}
      {open && <Drawer title={open.subject} onClose={() => setOpen(null)}><p className="mb-4 text-muted">To {open.to}, {dateTime(open.createdAt)}</p>{open.error && <p className="mb-4 text-bad">{open.error}</p>}{open.html ? <iframe title="Email" sandbox="allow-popups" srcDoc={open.html} className="h-[70dvh] w-full border border-line bg-paper" /> : <p className="text-muted">The content of sent emails is not stored.</p>}</Drawer>}
    </>
  )
}

interface Usage { state: { enabled: boolean; configured: boolean; used: number; budget: number }; byFeature: { _id: string; calls: number; failed: number; tokens: number; costUsd: number; latencyMs: number }[]; log: Page<{ _id: string; feature: string; model: string; promptTokens?: number; completionTokens?: number; costUsd?: number; latencyMs?: number; ok: boolean; errorCode?: string; createdAt: string }> }
export function AiUsage() {
  const { data, error, page, set } = useLog<Usage>('ai-usage')
  if (error) return <Failed error={error} />
  if (!data) return <Loading />
  const usd = (n?: number) => (n ? `$${n.toFixed(4)}` : '—')
  return (
    <>
      <PageHead title="AI usage"><span className="meta">{data.state.used.toLocaleString()} of {data.state.budget.toLocaleString()} tokens today</span></PageHead>
      {!data.state.configured && <p className="mb-4 border border-warn/60 p-3">No AI key is set on the server, so AI features are off. The site and admin work without them.</p>}
      <Panel title="Last 30 days">{data.byFeature.length ? <Table label="By feature" rows={data.byFeature} columns={[{ label: 'Feature', render: (f) => f._id }, { label: 'Calls', render: (f) => f.calls }, { label: 'Failed', render: (f) => f.failed }, { label: 'Tokens', render: (f) => f.tokens.toLocaleString() }, { label: 'Est. cost', render: (f) => usd(f.costUsd) }, { label: 'Average time', render: (f) => `${((f.latencyMs ?? 0) / 1000).toFixed(1)}s` }]} /> : <Empty>No AI calls yet.</Empty>}</Panel>
      {data.log.items.length > 0 && <div className="mt-4"><Table label="Calls" rows={data.log.items} columns={[{ label: 'When', render: (c) => dateTime(c.createdAt) }, { label: 'Feature', render: (c) => c.feature }, { label: 'Model', render: (c) => <span className="meta">{c.model}</span> }, { label: 'Tokens', render: (c) => ((c.promptTokens ?? 0) + (c.completionTokens ?? 0)).toLocaleString() }, { label: 'Est. cost', render: (c) => usd(c.costUsd) }, { label: 'Result', render: (c) => <Status value={c.ok ? 'ok' : (c.errorCode ?? 'failed')} /> }]} /><Pager page={page} pages={data.log.pages} set={set} /></div>}
    </>
  )
}
