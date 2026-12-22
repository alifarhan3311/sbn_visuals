import { STAGES, type Stage } from '@/types/admin'

export const VERSION_STATUS = { 'in-review': 'Waiting for you', 'changes-requested': 'Changes requested', approved: 'Approved' } as const
export const VersionBadge = ({ status }: { status: keyof typeof VERSION_STATUS }) => <span className={`meta whitespace-nowrap ${status === 'approved' ? 'text-scope' : status === 'in-review' ? 'text-warn' : 'text-muted'}`}>{VERSION_STATUS[status]}</span>

export function StageTracker({ stage }: { stage: Stage }) {
  const steps = STAGES.filter(([s]) => s !== 'complete')
  const at = stage === 'complete' ? steps.length : steps.findIndex(([s]) => s === stage)
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Progress">
      {steps.map(([s, label], i) => <li key={s} aria-current={i === at ? 'step' : undefined}><div className={`h-1.5 ${i < at ? 'bg-paper' : i === at ? 'bg-scope' : 'bg-line'}`} /><span className={`mt-2 block text-sm leading-5 ${i === at ? 'font-semibold' : 'text-muted'}`}>{label}<span className="sr-only">{i < at ? ', done' : i === at ? ', now' : ', later'}</span></span></li>)}
    </ol>
  )
}
export const days = (b: { start: string; end: string; allDay: boolean }) => {
  const day = (v: string) => new Date(v).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Karachi' })
  const time = (v: string) => new Date(v).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' })
  const [a, z] = [day(b.start), day(b.end)]
  return `${a}${b.allDay ? '' : `, ${time(b.start)}`}${a === z ? (b.allDay ? '' : ` to ${time(b.end)}`) : ` to ${z}`}`
}
