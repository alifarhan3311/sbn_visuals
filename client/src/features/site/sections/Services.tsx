import { buttonClass } from '@/components/ui/Button'
import { Section } from '@/components/ui/Section'
import { usePackages, useServices } from '@/hooks/useSite'
import { pkr } from '@/lib/format'
import { goToClip } from '@/lib/sequence'
import type { Service } from '@/types/api'
import { useExport } from '../exportStore'

function Row({ service: s, number }: { service: Service; number: number }) {
  return (
    <li className="focus-pull">
      <details className="group">
        <summary className="mx-auto w-fit list-none py-4 text-center lg:py-5">
          <h3 className="display flex items-start justify-center gap-3 text-[clamp(3rem,9vw,9rem)] group-hover:text-safelight">
            <span aria-hidden className="mt-1 font-sans text-base leading-none text-safelight lg:text-xl">[{String(number).padStart(2, '0')}]</span>{s.name}
          </h3>
          <p className="mx-auto mt-1 max-w-[60ch] text-muted">{s.blurb} <span className="whitespace-nowrap text-paper underline underline-offset-4 group-open:hidden">What you get</span></p>
        </summary>
        <div className="mx-auto mt-2 mb-10 grid max-w-5xl gap-8 border border-line p-5 sm:p-8 md:grid-cols-[2fr_1fr_auto] md:items-end">
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{s.deliverables.map((d) => <li key={d} className="bracket">{d}</li>)}</ul>
          {s.turnaround && <p><span className="block text-muted">Usually ready in</span><span className="display text-3xl">{s.turnaround}</span></p>}
          <a href={`/?service=${s.slug}#export`} onClick={(e) => { e.preventDefault(); useExport.getState().setService(s.slug); goToClip('export') }} className={buttonClass('primary')}>Book this</a>
        </div>
      </details>
    </li>
  )
}

const DROP = ['', 'lg:mt-20', 'lg:mt-8', 'lg:mt-28']

export function Services() {
  const { data: services } = useServices()
  const { data: packages } = usePackages()
  return (
    <Section id="services" title="What we do">
      <ul>{services?.map((s, i) => <Row key={s._id} service={s} number={i + 1} />)}</ul>
      {packages && packages.length > 0 && (
        <div className="mt-28 lg:mt-40">
          <h3 className="display text-[clamp(2.5rem,5vw,5rem)]">Prices</h3>
          <div className="mt-10 grid gap-y-12 lg:auto-cols-fr lg:grid-flow-col">
            {packages.map((p, i) => (
              <div key={p._id} className={`flex flex-col border-l border-line px-5 pb-2 lg:last:border-r ${DROP[i % DROP.length]}`}>
                <h4 className="bracket text-lg text-muted">{p.name}</h4>
                <p className="mt-16 text-muted">{p.isPlaceholderPricing ? 'Rough price, starts at' : 'Starts at'}</p>
                <p className="display text-[clamp(3.75rem,6.4vw,7rem)] whitespace-nowrap">{pkr(p.startingPricePKR)}</p>
                <ul className="mt-6 grid gap-1">{p.includes.map((x) => <li key={x}>{x}</li>)}</ul>
                <p className="mt-6 mb-8 text-sm text-muted">{p.revisionsIncluded} rounds of changes, ready in {p.deliveryDays} days.{p.excludes.length > 0 && ` Not included: ${p.excludes.join(', ').toLowerCase()}.`}</p>
                <div className="mt-auto"><button type="button" onClick={() => { useExport.getState().setTier(p.tier); goToClip('export') }} className={buttonClass('primary')}>Choose {p.name}</button></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  )
}
