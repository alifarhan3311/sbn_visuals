import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '@/lib/api'
import { pkr, shortDate } from '@/lib/format'
import { Bars, Empty, Failed, Loading, PageHead, Panel, Status } from '../ui'

interface Data {
  newLeads: number; pipeline: { key: string; count: number }[]; stages: { key: string; count: number }[]; pendingApprovals: number; openComments: number; unread: number; revenuePKR: number
  bookings: { _id: string; title: string; start: string; status: string; location?: string }[]; topProjects: { _id: string; title: string; stats: { opens: number } }[]
  ai: { enabled: boolean; configured: boolean; used: number; budget: number }; followUps: { _id: string; name: string; followUpAt: string }[]
}
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1).replace('-', ' ')

export default function Dashboard() {
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'dashboard'], queryFn: () => api.get<Data>('/admin/dashboard'), refetchInterval: 60_000 })
  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!data) return <Loading />
  const tiles: [string, string | number, string][] = [['New leads, 7 days', data.newLeads, 'leads'], ['Waiting for approval', data.pendingApprovals, 'delivery'], ['Open comments', data.openComments, 'review'], ['Unread messages', data.unread, 'delivery'], ['Revenue this month', pkr(data.revenuePKR), 'invoices']]
  return (
    <>
      <PageHead title="Dashboard" />
      <div className="mb-4 grid grid-cols-2 border border-line bg-panel lg:grid-cols-[1fr_1fr_1fr_1fr_1.6fr]">
        {tiles.map(([label, value, to]) => <Link key={label} to={`/admin/${to}`} className="border-line p-4 not-last:border-r hover:bg-line/50"><span className="block text-sm leading-5 text-muted">{label}</span><span className="mt-1 block text-3xl leading-10 font-bold tracking-tight whitespace-nowrap">{value}</span></Link>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Pipeline"><Bars rows={data.pipeline.map((p) => ({ label: cap(p.key), count: p.count }))} /></Panel>
        <Panel title="Projects by stage"><Bars rows={data.stages.map((p) => ({ label: cap(p.key), count: p.count }))} /></Panel>
        <Panel title="Next 7 days">{data.bookings.length ? data.bookings.map((b) => <Link key={b._id} to={`/admin/calendar?open=${b._id}`} className="flex justify-between gap-4 border-b border-line py-2 last:border-0 hover:underline"><span>{b.title}{b.location && <span className="text-muted">, {b.location}</span>}</span><span className="flex gap-4"><Status value={b.status} /><span className="meta self-center">{shortDate(b.start)}</span></span></Link>) : <Empty>No shoots booked.</Empty>}</Panel>
        <Panel title="Follow up today">{data.followUps.length ? data.followUps.map((l) => <Link key={l._id} to={`/admin/leads?open=${l._id}`} className="flex justify-between border-b border-line py-2 last:border-0 hover:underline"><span>{l.name}</span><span className="meta">{shortDate(l.followUpAt)}</span></Link>) : <Empty>No follow-ups due.</Empty>}</Panel>
        <Panel title="Most opened projects"><Bars rows={data.topProjects.map((p) => ({ label: p.title, count: p.stats.opens }))} /></Panel>
        <Panel title="AI budget today">
          {data.ai.configured ? <><p className="meta mb-3">{data.ai.used.toLocaleString()} of {data.ai.budget.toLocaleString()} tokens{!data.ai.enabled && ', switched off'}</p><div className="h-2 bg-line"><div className={`h-full ${data.ai.used >= data.ai.budget ? 'bg-bad' : 'bg-scope'}`} style={{ width: `${Math.min(100, (data.ai.used / Math.max(1, data.ai.budget)) * 100)}%` }} /></div></> : <Empty>AI is off. Add a Gemini key to switch it on.</Empty>}
        </Panel>
      </div>
    </>
  )
}
