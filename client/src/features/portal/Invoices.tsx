import { useQuery } from '@tanstack/react-query'
import { buttonClass } from '@/components/ui/Button'
import { Failed, Loading } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import { pkr, shortDate } from '@/lib/format'
import type { PortalInvoice } from '@/types/portal'

export default function Invoices() {
  const { data, error, refetch } = useQuery({ queryKey: ['portal', 'invoices'], queryFn: () => api.get<PortalInvoice[]>('/client/invoices') })
  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!data) return <Loading />
  return (
    <>
      <h1 className="mb-6 text-3xl leading-10 font-bold tracking-tight">Invoices</h1>
      {!data.length && <p>You have no invoices yet.</p>}
      <ul className="grid max-w-3xl gap-4">{data.map((i) => {
        const late = i.status !== 'paid' && i.dueAt && new Date(i.dueAt) < new Date()
        return (
          <li key={i._id} className="border border-line bg-panel p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-bold">{i.number}</h2><span className={i.status === 'paid' ? 'text-scope' : late ? 'text-bad' : 'text-warn'}>{i.status === 'paid' ? `Paid ${shortDate(i.paidAt)}` : late ? `Overdue since ${shortDate(i.dueAt)}` : i.status === 'partial' ? 'Part paid' : i.dueAt ? `Due ${shortDate(i.dueAt)}` : 'Waiting for payment'}</span></div>
            <ul className="my-4">{i.items.map((l, n) => <li key={n} className="flex justify-between gap-4 border-b border-line py-2"><span>{l.description}{l.qty !== 1 && <span className="text-muted"> × {l.qty}</span>}</span><span className="whitespace-nowrap">{pkr(l.totalPKR)}</span></li>)}
              {i.discountPKR > 0 && <li className="flex justify-between border-b border-line py-2"><span>Discount</span><span>- {pkr(i.discountPKR)}</span></li>}
              <li className="flex justify-between py-2 text-lg font-bold"><span>Total</span><span>{pkr(i.totalPKR)}</span></li>
              {i.status !== 'paid' && i.advancePaidPKR > 0 && <><li className="flex justify-between"><span>Paid so far</span><span>{pkr(i.advancePaidPKR)}</span></li><li className="flex justify-between font-bold"><span>Left to pay</span><span>{pkr(i.totalPKR - i.advancePaidPKR)}</span></li></>}
              {i.status === 'sent' && i.advancePercent > 0 && i.advancePercent < 100 && i.advancePaidPKR === 0 && <li className="flex justify-between"><span>Advance to start, {i.advancePercent}%</span><span>{pkr((i.totalPKR * i.advancePercent) / 100)}</span></li>}</ul>
            {i.status !== 'paid' && i.paymentNote && <div className="mb-4 border-l-2 border-muted pl-4"><p className="font-semibold">How to pay</p><p className="whitespace-pre-line">{i.paymentNote}</p></div>}
            <a href={`${api.base}/client/invoices/${i._id}/pdf`} target="_blank" rel="noreferrer" className={buttonClass('outline')}>View PDF</a>
          </li>
        )
      })}</ul>
    </>
  )
}
