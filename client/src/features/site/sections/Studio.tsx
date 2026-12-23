import { ButtonLink } from '@/components/ui/Button'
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
      <div className={`grid gap-10 lg:gap-16 ${s?.portrait?.url ? 'lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' : ''}`}>
        {s?.portrait?.url && <img src={s.portrait.url} alt={s.portrait.alt || s.ownerName} loading="lazy" className="aspect-[4/5] w-full rounded-[28px] object-cover" />}
        <div>
          <p className="max-w-[26ch] text-[clamp(1.750rem,3.600vw,3.250rem)] leading-[1.150] font-bold tracking-tight">{s?.ownerName ?? 'The director'} directs your shoot and grades it too. The look you agree on set is the look you get.</p>
          {s?.ownerTitle && <p className="mt-5 text-lg text-muted">{s.ownerName}, {s.ownerTitle}</p>}
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <div className="flex flex-col items-start rounded-[28px] bg-panel p-6 sm:p-8">
              <h3 className="text-2xl font-bold">Visit the studio</h3>
              <address className="mt-3 mb-6 max-w-[36ch] text-muted not-italic">{s?.address}</address>
              <ButtonLink href={s?.mapsUrl} target="_blank" rel="noreferrer" variant="solid" className="mt-auto">Get directions</ButtonLink>
            </div>
            {gear && gear.length > 0 && (
              <div className="rounded-[28px] bg-panel p-6 sm:p-8">
                <h3 className="text-2xl font-bold">What we bring</h3>
                <ul className="mt-4 flex flex-wrap gap-2">{gear.map((g) => <li key={g._id} title={g.note} className="rounded-full border border-line px-4 py-2 text-base">{g.name}</li>)}</ul>
                {s?.deckPdfUrl && <a href={s.deckPdfUrl} download onClick={() => track('deck_download')} className="mt-5 inline-flex min-h-11 items-center underline underline-offset-4">Download our profile (PDF)</a>}
              </div>
            )}
          </div>
        </div>
      </div>
      {testimonials && testimonials.length > 0 && (
        <ul className="mt-20 grid gap-4 md:grid-cols-2">{testimonials.map((t) => <li key={t._id} className="rounded-[28px] bg-panel p-6 sm:p-8"><blockquote className="text-2xl leading-9 font-semibold">{t.body}</blockquote><p className="mt-4 text-muted">{t.clientName}{t.company && `, ${t.company}`}</p></li>)}</ul>
      )}
      {logos && logos.length > 0 && (
        <ul aria-label="Clients" className="mt-20 flex flex-wrap items-center gap-12">{logos.map((l) => <li key={l._id}>{l.logo?.url ? <img src={l.logo.url} alt={l.name} loading="lazy" className="h-10 w-auto" /> : l.name}</li>)}</ul>
      )}
      {faqs && faqs.length > 0 && (
        <div className="mt-20 grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
          <h3 className="display text-[clamp(2rem,5vw,4rem)]">Questions</h3>
          <div>{faqs.map((f) => (
            <details key={f._id} className="group border-t border-line last:border-b">
              <summary className="flex min-h-16 list-none items-center justify-between gap-4 py-3 text-xl leading-7 font-semibold">{f.question}<span aria-hidden className="text-2xl transition-transform group-open:rotate-45">+</span></summary>
              <p className="max-w-[62ch] pb-6 text-muted">{f.answer}</p>
            </details>
          ))}</div>
        </div>
      )}
    </Section>
  )
}
