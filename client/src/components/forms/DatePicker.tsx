import { useState } from 'react'

const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date())

/** Month grid that disables past and already booked days, which a native date input cannot do. */
export function DatePicker({ id, value, onChange, blocked }: { id?: string; value: string; onChange: (value: string) => void; blocked: string[] }) {
  const now = today()
  const [open, setOpen] = useState(false)
  const [view, setView] = useState(() => { const [y, m] = (value || now).split('-').map(Number); return { y: y!, m: m! - 1 } })
  const taken = new Set(blocked)
  const first = (new Date(view.y, view.m, 1).getDay() + 6) % 7
  const count = new Date(view.y, view.m + 1, 0).getDate()
  const move = (by: number) => { const d = new Date(view.y, view.m + by, 1); setView({ y: d.getFullYear(), m: d.getMonth() }) }
  const label = value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Not decided yet'
  return (
    <div className="relative" onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <button id={id} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="field min-h-11 w-full border border-muted/50 bg-ink px-3 text-left font-mono text-[14px] hover:border-muted">{label}</button>
      {open && (
        <div className="absolute z-20 mt-1 w-full rounded-2xl min-w-72 border border-muted/50 bg-panel p-3">
          <div className="meta flex items-center justify-between">
            <button type="button" aria-label="Previous month" disabled={iso(view.y, view.m, 1) <= now} onClick={() => move(-1)} className="size-10 disabled:opacity-30">◄</button>
            <span aria-live="polite">{new Date(view.y, view.m).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</span>
            <button type="button" aria-label="Next month" onClick={() => move(1)} className="size-10">►</button>
          </div>
          <div className="meta grid grid-cols-7 text-center">
            {['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map((d) => <span key={d} aria-hidden className="py-2 text-muted">{d}</span>)}
            {Array.from({ length: count }, (_, i) => {
              const day = iso(view.y, view.m, i + 1)
              const booked = taken.has(day)
              return (
                <button key={day} type="button" disabled={day < now || booked} aria-pressed={day === value} aria-label={`${day}${booked ? ', booked' : ''}`} style={i === 0 ? { gridColumnStart: first + 1 } : undefined}
                  onClick={() => { onChange(day); setOpen(false) }} className={`h-9 hover:bg-line aria-pressed:bg-paper aria-pressed:text-ink disabled:opacity-35 disabled:hover:bg-transparent ${booked ? 'line-through' : ''}`}>
                  {i + 1}
                </button>
              )
            })}
          </div>
          {value && <button type="button" onClick={() => { onChange(''); setOpen(false) }} className="meta mt-2 h-10 text-muted hover:text-paper">Clear date</button>}
        </div>
      )}
    </div>
  )
}
