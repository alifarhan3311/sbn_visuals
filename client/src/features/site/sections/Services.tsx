import { useEffect, useRef, useState } from 'react'
import { buttonClass } from '@/components/ui/Button'
import { Lines } from '@/components/ui/Reveal'
import { Section } from '@/components/ui/Section'
import { useOnScreen } from '@/components/work/Frame'
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery'
import { usePackages, useServices, useSettings } from '@/hooks/useSite'
import { pkr } from '@/lib/format'
import { gsap } from '@/lib/gsap'
import { goToClip } from '@/lib/sequence'
import type { Service } from '@/types/api'
import { useExport } from '../exportStore'

function Row({ service: s, number, onOver, onOpen }: { service: Service; number: number; onOver: () => void; onOpen: () => void }) {
  return (
    <li className="focus-pull">
      <details className="group">
        <summary onPointerEnter={onOver} onPointerLeave={onOpen} onClick={onOpen} className="mx-auto w-fit list-none py-4 text-center lg:py-5">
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

/** Digits roll into place the first time the price is on screen. */
function Rolling({ text }: { text: string }) {
  const [box, seen] = useOnScreen<HTMLSpanElement>(true, 0.5)
  const [done, setDone] = useState(false)
  useEffect(() => { if (seen) setDone(true) }, [seen])
  return (
    <span ref={box} className="inline-block">
      <span className="sr-only">{text}</span>
      <span aria-hidden className="flex">
        {[...text].map((c, i) => /\d/.test(c)
          ? <span key={i} className="h-[0.92em] overflow-hidden"><span className="block transition-transform duration-1000 ease-out" style={{ transform: `translateY(${done ? -Number(c) * 0.92 : 0}em)`, transitionDelay: `${i * 70}ms` }}>{Array.from({ length: 10 }, (_, d) => <span key={d} className="block h-[0.92em]">{d}</span>)}</span></span>
          : <span key={i} className="whitespace-pre">{c}</span>)}
      </span>
    </span>
  )
}

/** A picture from the gallery that trails the mouse over the list of services. */
function Trail({ index }: { index: number | null }) {
  const { data: s } = useSettings()
  const box = useRef<HTMLDivElement>(null)
  const pictures = [...(s?.galleryWedding ?? []), ...(s?.galleryCorporate ?? [])].filter((m) => m.resourceType === 'image' && m.url)
  useEffect(() => {
    if (index === null || !box.current) return
    const x = gsap.quickTo(box.current, 'x', { duration: 0.6, ease: 'power3' }), y = gsap.quickTo(box.current, 'y', { duration: 0.6, ease: 'power3' })
    const move = (e: PointerEvent) => { x(Math.min(e.clientX + 32, innerWidth - 270)); y(Math.min(e.clientY + 40, innerHeight - 320)) }
    window.addEventListener('pointermove', move)
    return () => window.removeEventListener('pointermove', move)
  }, [index])
  if (!pictures.length) return null
  return (
    <div ref={box} aria-hidden className={`ticks pointer-events-none fixed top-0 left-0 z-30 h-72 w-60 overflow-hidden transition-opacity duration-300 ${index === null ? 'opacity-0' : ''}`}>
      {index !== null && <img key={index} src={pictures[(index * 3) % pictures.length]!.url} alt="" className="uncover size-full object-cover" />}
    </div>
  )
}

const DROP = ['', 'lg:mt-20', 'lg:mt-8', 'lg:mt-28']

export function Services() {
  const { data: services } = useServices()
  const { data: packages } = usePackages()
  const [over, setOver] = useState<number | null>(null)
  const mouse = useMediaQuery('(hover: hover) and (pointer: fine)')
  const reduced = useReducedMotion()
  return (
    <Section id="services" title="What we do">
      <ul onPointerLeave={() => setOver(null)}>{services?.map((s, i) => <Row key={s._id} service={s} number={i + 1} onOver={() => setOver(i)} onOpen={() => setOver(null)} />)}</ul>
      {mouse && !reduced && <Trail index={over} />}
      {packages && packages.length > 0 && (
        <div className="mt-28 lg:mt-40">
          <Lines as="h3" lines={['Prices']} className="text-[clamp(2.5rem,5vw,5rem)]" />
          <div className="stagger mt-10 grid gap-y-12 lg:auto-cols-fr lg:grid-flow-col">
            {packages.map((p, i) => (
              <div key={p._id} className={`rule-y flex flex-col border-line px-5 pb-2 lg:last:border-r ${DROP[i % DROP.length]}`}>
                <h4 className="bracket text-lg text-muted">{p.name}</h4>
                <p className="mt-16 text-muted">{p.isPlaceholderPricing ? 'Rough price, starts at' : 'Starts at'}</p>
                <p className="display text-[clamp(3.75rem,6.4vw,7rem)] whitespace-nowrap"><Rolling text={pkr(p.startingPricePKR)} /></p>
                <ul className="stagger mt-6 grid gap-1">{p.includes.map((x) => <li key={x} className="rise">{x}</li>)}</ul>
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
