import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { Bars, Empty, Failed, Loading, PageHead, Panel } from '../ui'

type Row = { label: string; count: number }
interface Data { visitors: number; events: Record<string, number>; daily: { day: string; views: number }[]; funnel: Row[]; sources: Row[]; services: Row[]; works: Row[] }
const EVENTS: [string, string][] = [['page_view', 'Page views'], ['reel_play', 'Showreel plays'], ['work_open', 'Projects opened'], ['whatsapp_click', 'WhatsApp clicks'], ['deck_download', 'Profile downloads'], ['ai_search', 'AI searches'], ['brief_started', 'Briefs started'], ['brief_completed', 'Briefs finished'], ['addon_viewed', 'Add-ons seen'], ['addon_accepted', 'Add-ons added'], ['form_submit', 'Forms sent']]

export default function Analytics() {
  const [range, setRange] = useState(30)
  const { data, error } = useQuery({ queryKey: ['admin', 'analytics', range], queryFn: () => api.get<Data>(`/admin/analytics?range=${range}`), placeholderData: (p) => p })
  return (
    <>
      <PageHead title="Analytics"><div role="group" aria-label="Period" className="flex">{[7, 30, 90].map((n) => <Button key={n} aria-pressed={range === n} variant={range === n ? 'solid' : 'outline'} onClick={() => setRange(n)}>{n} days</Button>)}</div></PageHead>
      {error && <Failed error={error} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Panel title="Page views per day" className="lg:col-span-2"><Daily rows={data.daily} /></Panel>
          <Panel title="From visit to won"><Bars rows={data.funnel} /><p className="mt-4 text-sm leading-5 text-muted">Visitors are counted per browser session, without cookies.</p></Panel>
          <Panel title="Where leads came from"><Bars rows={data.sources} /></Panel>
          <Panel title="Leads by service"><Bars rows={data.services.map((s) => ({ ...s, label: s.label.replace(/-/g, ' ') }))} /></Panel>
          <Panel title="Most opened projects"><Bars rows={data.works} /></Panel>
          <Panel title="All events" className="lg:col-span-2"><dl className="grid gap-x-12 sm:grid-cols-2">{EVENTS.map(([k, l]) => <div key={k} className="flex justify-between border-b border-line py-2"><dt>{l}</dt><dd className="meta self-center">{(data.events[k] ?? 0).toLocaleString()}</dd></div>)}</dl></Panel>
        </div>
      )}
    </>
  )
}

function Daily({ rows }: { rows: Data['daily'] }) {
  const [hover, setHover] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const max = Math.max(...rows.map((r) => r.views))
  if (!max) return <Empty>No visits in this period.</Empty>
  const total = rows.reduce((s, r) => s + r.views, 0)
  const row = hover === null ? null : rows[hover]!
  return (
    <>
      <div className="mb-3 flex items-center justify-between"><p className="meta" aria-live="polite">{row ? `${shortDate(row.day)}: ${row.views} views` : `${total.toLocaleString()} views in total, busiest day ${max}`}</p><Button variant="ghost" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show table'}</Button></div>
      {table ? (
        <div className="max-h-64 overflow-auto"><table className="w-full text-left"><thead><tr><th scope="col" className="meta py-1 text-muted">Day</th><th scope="col" className="meta py-1 text-right text-muted">Views</th></tr></thead><tbody>{[...rows].reverse().map((r) => <tr key={r.day} className="border-t border-line"><td className="py-1">{shortDate(r.day)}</td><td className="meta text-right">{r.views}</td></tr>)}</tbody></table></div>
      ) : (
        <>
          <div role="img" aria-label={`Daily page views. ${total} in total, ${max} on the busiest day.`} className="flex h-40 border-b border-muted/50" onPointerLeave={() => setHover(null)}>
            {rows.map((r, i) => <div key={r.day} onPointerEnter={() => setHover(i)} className="flex flex-1 items-end justify-center px-px hover:bg-line/60"><div className="w-full max-w-6 rounded-t-[4px] bg-scope" style={{ height: `${(r.views / max) * 100}%`, minHeight: r.views ? 2 : 0 }} /></div>)}
          </div>
          <div className="meta mt-2 flex justify-between text-muted"><span>{shortDate(rows[0]!.day)}</span><span>{shortDate(rows.at(-1)!.day)}</span></div>
        </>
      )}
    </>
  )
}
