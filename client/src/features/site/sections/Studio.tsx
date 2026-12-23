import { ButtonLink } from '@/components/ui/Button'
import { Lines } from '@/components/ui/Reveal'
import { Section } from '@/components/ui/Section'
import { useClientLogos, useFaqs, useGear, useSettings, useTestimonials } from '@/hooks/useSite'
import { track } from '@/lib/analytics'

export function Studio() {
  const { data: s } = useSettings()
  const { data: gear } = useGear()
  const { data: faqs } = useFaqs()
  const { data: testimonials } = useTestimonials()
  const { data: logos } = useClientLogos()
  return (
    <Section id="studio" title="Who you work with">
      <div className="grid gap-y-12 lg:grid-cols-4">
        <div className="lg:col-span-2 lg:pr-10">
          {s?.portrait?.url && <div className="film mb-8"><img src={s.portrait.url} alt={s.portrait.alt || s.ownerName} loading="lazy" className="aspect-[4/3] w-full object-cover grayscale" /></div>}
          <p className="ink-fill display w-fit text-[clamp(3.5rem,7vw,7.5rem)]">{s?.ownerName}</p>
          {s?.ownerTitle && <p className="rise bracket mt-2 text-lg text-muted">{s.ownerTitle}</p>}
        </div>
        <div className="rule-y flex flex-col items-start px-5">
          <h3 className="bracket text-lg text-muted">Visit the studio</h3>
          <address className="rise mt-10 mb-8 max-w-[32ch] not-italic">{s?.address}</address>
          <ButtonLink href={s?.mapsUrl} target="_blank" rel="noreferrer" variant="primary" className="mt-auto">Get directions</ButtonLink>
        </div>
        {gear && gear.length > 0 && (
          <div className="rule-y border-line px-5 lg:border-r">
            <h3 className="bracket text-lg text-muted">What we bring</h3>
            <ul className="stagger mt-10 grid gap-1">{gear.map((g) => <li key={g._id} title={g.note} className="rise">{g.name}</li>)}</ul>
            {s?.deckPdfUrl && <a href={s.deckPdfUrl} download onClick={() => track('deck_download')} className="mt-6 inline-flex min-h-11 items-center underline underline-offset-4">Download our profile (PDF)</a>}
          </div>
        )}
      </div>
      {testimonials && testimonials.length > 0 && (
        <ul className="stagger mt-20 grid gap-4 md:grid-cols-2">{testimonials.map((t) => <li key={t._id} className="rise ticks bg-panel p-8 sm:p-10"><blockquote className="display text-4xl">{t.body}</blockquote><p className="mt-4 text-muted">{t.clientName}{t.company && `, ${t.company}`}</p></li>)}</ul>
      )}
      {logos && logos.length > 0 && (
        <ul aria-label="Clients" className="stagger mt-20 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">{logos.map((l) => <li key={l._id} className="rise grid min-h-32 place-items-center bg-panel p-6">{l.logo?.url ? <img src={l.logo.url} alt={l.name} loading="lazy" className="h-10 w-auto" /> : l.name}</li>)}</ul>
      )}
      {faqs && faqs.length > 0 && (
        <div className="mt-28 grid gap-6 lg:grid-cols-2 lg:gap-0">
          <Lines as="h3" lines={['Questions']} className="text-[clamp(2.5rem,5vw,5rem)]" />
          <div>{faqs.map((f) => (
            <details key={f._id} className="rule-x group last:border-b last:border-line">
              <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-3 text-xl leading-7">{f.question}<span aria-hidden className="text-2xl text-safelight transition-transform group-open:rotate-45">+</span></summary>
              <p className="max-w-[62ch] pb-6 text-muted">{f.answer}</p>
            </details>
          ))}</div>
        </div>
      )}
    </Section>
  )
}
