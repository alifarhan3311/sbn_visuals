import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import type { Booking } from '@/types/admin'
import { Editor } from '../ResourcePage'
import { bookings } from '../resources'
import { Failed, PageHead, toastError } from '../ui'

const DAY = 86_400_000
const key = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const monday = (d: Date) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x }
const TONE = { confirmed: 'border-scope', tentative: 'border-warn border-dashed', completed: 'border-line text-muted', cancelled: 'border-line text-muted line-through' }

export default function Calendar() {
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState<'month' | 'week'>('month')
  const [at, setAt] = useState(new Date())
  const [editing, setEditing] = useState<Booking | { start: string; end: string } | null>(null)
  const from = view === 'week' ? monday(at) : monday(new Date(at.getFullYear(), at.getMonth(), 1))
  const lastDay = new Date(at.getFullYear(), at.getMonth() + 1, 0)
  const count = view === 'week' ? 7 : Math.ceil((lastDay.getTime() - from.getTime() + DAY / 2) / (7 * DAY)) * 7
  const days = Array.from({ length: count }, (_, i) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + i))
  const { data, error } = useQuery({ queryKey: ['admin', 'bookings', key(days[0]!), count], queryFn: () => api.get<Booking[]>(`/admin/bookings/range?from=${days[0]!.toISOString()}&to=${new Date(days.at(-1)!.getTime() + DAY).toISOString()}`), placeholderData: (p) => p })
  const open = params.get('open')
  useEffect(() => { if (open) api.get<Booking>(`/admin/bookings/${open}`).then(setEditing, toastError).finally(() => setParams({}, { replace: true })) }, [open, setParams])
  useEffect(() => { const add = () => setEditing({ start: key(new Date()), end: key(new Date()) }); window.addEventListener('admin:new', add); return () => window.removeEventListener('admin:new', add) }, [])
  const move = (n: number) => setAt(view === 'week' ? new Date(at.getTime() + n * 7 * DAY) : new Date(at.getFullYear(), at.getMonth() + n, 1))
  const today = key(new Date())
  const existing = editing && '_id' in editing ? editing : null
  return (
    <>
      <PageHead title="Calendar">
        <div className="flex items-center"><Button variant="ghost" aria-label="Earlier" onClick={() => move(-1)}>◄</Button><span className="min-w-40 text-center font-semibold" aria-live="polite">{at.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span><Button variant="ghost" aria-label="Later" onClick={() => move(1)}>►</Button></div>
        <Button onClick={() => setAt(new Date())}>Today</Button>
        <div role="group" aria-label="View" className="flex">{(['month', 'week'] as const).map((v) => <Button key={v} aria-pressed={view === v} variant={view === v ? 'solid' : 'outline'} onClick={() => setView(v)}>{v}</Button>)}</div>
        <Button variant="primary" onClick={() => setEditing({ start: today, end: today })}>New booking</Button>
      </PageHead>
      {error && <Failed error={error} />}
      <div className="overflow-x-auto"><div className="grid min-w-[760px] grid-cols-7 border-t border-l border-line">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="meta border-r border-b border-line p-2 text-muted">{d}</div>)}
        {days.map((d) => {
          const k = key(d)
          const here = data?.filter((b) => key(new Date(b.start)) <= k && key(new Date(b.end)) >= k) ?? []
          return (
            <div key={k} className={`border-r border-b border-line p-1 ${view === 'week' ? 'min-h-[60dvh]' : 'min-h-28'} ${view === 'month' && d.getMonth() !== at.getMonth() ? 'opacity-65' : ''}`}>
              <button type="button" aria-label={`Add booking on ${k}`} onClick={() => setEditing({ start: k, end: k })} className={`meta grid size-8 place-items-center hover:bg-line ${k === today ? 'bg-paper text-ink' : ''}`}>{d.getDate()}</button>
              {here.map((b) => <button key={b._id} type="button" onClick={() => setEditing(b)} title={`${b.title} (${b.status})`} className={`mt-1 block w-full truncate border-l-2 bg-panel px-2 py-1 text-left text-sm leading-5 hover:bg-line ${TONE[b.status]}`}>{b.title}</button>)}
            </div>
          )
        })}
      </div></div>
      <p className="meta mt-3 text-muted">Solid edge: confirmed, blocked on the site. Dashed edge: tentative.</p>
      {editing && <Editor key={existing?._id ?? 'new'} row={existing as any} resource={{ ...bookings, empty: { ...bookings.empty, ...editing } }} onClose={() => setEditing(null)} onSaved={(row) => setEditing(row as unknown as Booking)} refresh={() => { void client.invalidateQueries({ queryKey: ['admin', 'bookings'] }) }} />}
    </>
  )
}
