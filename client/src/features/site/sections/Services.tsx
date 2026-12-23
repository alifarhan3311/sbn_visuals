import { buttonClass } from '@/components/ui/Button'
import { Section } from '@/components/ui/Section'
import { usePackages, useServices } from '@/hooks/useSite'
import { pkr } from '@/lib/format'
import { goToClip } from '@/lib/sequence'
import type { Service } from '@/types/api'
import { useExport } from '../exportStore'

function Row({ service: s }: { service: Service }) {
  return (
    <li className="border-t border-line last:border-b">
      <details className="group">
        <summary className="grid list-none grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 py-5 md:grid-cols-[minmax(0,1.200fr)_minmax(0,1fr)_auto]">
          <h3 className="text-2xl leading-8 font-bold tracking-tight md:text-[2rem] md:leading-10">{s.name}</h3>
          <p className="text-muted max-md:col-start-1">{s.blurb}</p>
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-panel text-2xl transition-transform group-open:rotate-45 max-md:col-start-2 max-md:row-start-1">+</span>
        </summary>
        <div className="mb-6 grid gap-6 rounded-3xl bg-panel p-5 sm:p-7 md:grid-cols-[2fr_1fr_auto] md:items-end">
          <ul className="grid list-disc gap-x-8 gap-y-2 pl-5 sm:grid-cols-2">{s.deliverables.map((d) => <li key={d}>{d}</li>)}</ul>
          {s.turnaround && <p><span className="block text-muted">Usually ready in</span><span className="text-xl font-bold">{s.turnaround}</span></p>}
          <a href={`/?service=${s.slug}#export`} onClick={(e) => { e.preventDefault(); useExport.getState().setService(s.slug); goToClip('export') }} className={buttonClass('solid')}>Book this</a>
        </div>
      </details>
    </li>
  )
}

export function Services() {
  const { data: services } = useServices()
  const { data: packages } = usePackages()
  return (
    <Section id="services" title="What we do" field="on-paper">
      <ul>{services?.map((s) => <Row key={s._id} service={s} />)}</ul>
      {packages && packages.length > 0 && (
        <div className="mt-20">
          <h3 className="display text-[clamp(2rem,5vw,4rem)]">Prices</h3>
          <div className="mt-8 grid gap-4 lg:grid-cols-3">
            {packages.map((p, i) => (
              <div key={p._id} className={`flex flex-col rounded-[28px] p-6 sm:p-8 ${i === 1 ? 'on-pink' : 'bg-panel'}`}>
                <h4 className="text-2xl font-bold">{p.name}</h4>
                <p className="mt-6 text-muted">{p.isPlaceholderPricing ? 'Rough price, starts at' : 'Starts at'}</p>
                <p className="text-[2.500rem] leading-12 font-extrabold tracking-tight">{pkr(p.startingPricePKR)}</p>
                <ul className="mt-6 grid list-disc gap-2 pl-5">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                <p className="mt-6 text-muted">{p.revisionsIncluded} rounds of changes, ready in {p.deliveryDays} days.{p.excludes.length > 0 && ` Not included: ${p.excludes.join(', ').toLowerCase()}.`}</p>
                <div className="mt-auto pt-6"><button type="button" onClick={() => { useExport.getState().setTier(p.tier); goToClip('export') }} className={buttonClass('solid', 'w-full')}>Choose {p.name}</button></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  )
}
