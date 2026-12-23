import { useState } from 'react'
import { Section } from '@/components/ui/Section'
import { buttonClass } from '@/components/ui/Button'
import { usePackages, useServices } from '@/hooks/useSite'
import { pkr } from '@/lib/format'
import { goToClip } from '@/lib/sequence'
import type { Service } from '@/types/api'
import { useExport } from '../exportStore'

function Knob({ label, value, lifted }: { label: string; value: number; lifted: boolean }) {
  const shown = lifted ? Math.min(100, value + 6) : value
  return (
    <div aria-hidden className="flex w-20 flex-col items-center gap-2">
      <div className="relative size-10 rounded-full border border-muted/50 bg-ink transition-transform duration-300" style={{ transform: `rotate(${-135 + shown * 2.7}deg)` }}>
        <span className="absolute top-1 left-1/2 h-3 w-0.5 -translate-x-1/2 bg-paper" />
      </div>
      <span className="meta text-[11px] text-muted">{label}</span>
    </div>
  )
}

function Unit({ service, index }: { service: Service; index: number }) {
  const [open, setOpen] = useState(false)
  const [hover, setHover] = useState(false)
  const id = `svc-${service.slug}`
  return (
    <li className="border border-line bg-panel" onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}>
      <div className="grid items-center gap-x-8 gap-y-4 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1.3fr)_auto_auto]">
        <h3 className="text-2xl leading-7 font-bold tracking-tight">
          <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} className="flex w-full items-baseline gap-4 text-left">
            <span className="meta text-muted">FX{index + 1}</span>{service.name}
          </button>
        </h3>
        <p className="text-muted">{service.blurb}</p>
        <div className="hidden xl:flex">{service.params.map((p) => <Knob key={p.label} {...p} lifted={hover || open} />)}</div>
        <button type="button" aria-hidden tabIndex={-1} onClick={() => setOpen(!open)} className="meta hidden h-10 w-10 border border-line text-base lg:block">{open ? '−' : '+'}</button>
      </div>
      {open && (
        <div id={id} className="grid gap-8 border-t border-line p-4 sm:p-6 md:grid-cols-[2fr_1fr_auto] md:items-end">
          <ul className="grid gap-2 sm:grid-cols-2">{service.deliverables.map((d) => <li key={d} className="border-t border-line pt-2">{d}</li>)}</ul>
          <p className="meta"><span className="block text-muted">TYPICAL TURNAROUND</span>{service.turnaround}</p>
          <a href={`/?service=${service.slug}#export`} onClick={(e) => { e.preventDefault(); useExport.getState().setService(service.slug); goToClip('export') }} className={buttonClass('outline')}>Send to export</a>
        </div>
      )}
    </li>
  )
}

export function Services() {
  const { data: services } = useServices()
  const { data: packages } = usePackages()
  return (
    <Section id="services" label="C04_SERVICES" title={['Effects', 'rack']} intro="Eight things we do. Load one, or chain a few on the same project.">
      <ul className="grid gap-1">{services?.map((s, i) => <Unit key={s._id} service={s} index={i} />)}</ul>
      {packages && packages.length > 0 && (
        <div className="mt-24">
          <h3 className="display text-5xl">Rate card</h3>
          <div className="mt-8 grid border border-line lg:grid-cols-3">
            {packages.map((p) => (
              <div key={p._id} className="flex flex-col border-line p-6 not-last:border-b lg:not-last:border-r lg:not-last:border-b-0">
                <div className="flex items-center justify-between">
                  <h4 className="text-2xl font-bold">{p.name}</h4>
                  {p.isPlaceholderPricing && <span className="meta border border-muted/60 px-2 py-0.5 text-muted">INDICATIVE</span>}
                </div>
                <p className="mt-6"><span className="meta block text-muted">STARTING FROM</span><span className="font-mono text-3xl leading-10 font-semibold tracking-tight">{pkr(p.startingPricePKR)}</span></p>
                <ul className="mt-6 grid gap-2">{p.includes.map((x) => <li key={x} className="border-t border-line pt-2">{x}</li>)}</ul>
                {p.excludes.length > 0 && <p className="mt-4 text-sm leading-5 text-muted">Not included: {p.excludes.join(', ').toLowerCase()}</p>}
                <p className="meta mt-6 mb-6 text-muted">{p.revisionsIncluded} revision rounds · {p.deliveryDays} days</p>
                <button type="button" onClick={() => { useExport.getState().setTier(p.tier); goToClip('export') }} className={buttonClass('outline', 'mt-auto self-start')}>Choose {p.name}</button>
              </div>
            ))}
          </div>
        </div>
      )}
    </Section>
  )
}
