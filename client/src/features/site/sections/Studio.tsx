import { Section } from '@/components/ui/Section'
import { ButtonLink } from '@/components/ui/Button'
import { Brackets, MediaOffline } from '@/components/work/Frame'
import { useClientLogos, useFaqs, useGear, useSettings, useTestimonials } from '@/hooks/useSite'
import { track } from '@/lib/analytics'

export function Studio() {
  const { data: s } = useSettings()
  const { data: gear } = useGear()
  const { data: faqs } = useFaqs()
  const { data: testimonials } = useTestimonials()
  const { data: logos } = useClientLogos()
  return (
    <Section id="studio" label="C06_STUDIO" title={['Who is', 'behind it']}>
      <div className="grid gap-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-24">
        <figure className="self-start">
          <div className="relative p-3">
            {s?.portrait?.url
              ? <img src={s.portrait.url} alt={s.portrait.alt || s.ownerName} loading="lazy" className="aspect-[4/5] w-full object-cover" />
              : <MediaOffline className="aspect-[4/5]" label="PORTRAIT OFFLINE" />}
            <Brackets />
          </div>
          <figcaption className="meta mt-4 px-3"><span className="block">{s?.ownerName}</span><span className="text-muted">{s?.ownerTitle}</span></figcaption>
        </figure>
        <div>
          <p className="max-w-[46ch] text-2xl leading-9">SBN Visuals is run by {s?.ownerName ?? 'its director'}. The person who directs your shoot also grades it, so the look agreed on set is the look you get.</p>
          {gear && gear.length > 0 && (
            <table className="meta mt-12 w-full">
              <caption className="mb-3 text-left text-muted">GEAR</caption>
              <tbody>{gear.map((g) => <tr key={g._id} className="border-t border-line"><th scope="row" className="w-28 py-3 text-left font-normal text-muted uppercase">{g.category}</th><td className="py-3">{g.name}{g.note && <span className="text-muted"> · {g.note}</span>}</td></tr>)}</tbody>
            </table>
          )}
          <div className="mt-12 grid border border-line sm:grid-cols-[1.2fr_1fr]">
            <a href={s?.mapsUrl} target="_blank" rel="noreferrer" className="relative grid min-h-48 place-items-center overflow-hidden border-line max-sm:border-b sm:border-r" aria-label="Open the studio in Google Maps">
              <svg aria-hidden viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full stroke-line" fill="none">
                <path strokeWidth="14" d="M-10 170 420 60" /><path strokeWidth="5" d="M60-10 130 250M170-10 235 250M290-10 345 250M-10 90 420-20M-10 235 420 130" />
              </svg>
              <span aria-hidden className="relative size-4 rotate-45 bg-paper" />
            </a>
            <div className="flex flex-col p-6">
              <address className="not-italic">{s?.address}</address>
              <a href={s?.mapsUrl} target="_blank" rel="noreferrer" className="meta mt-auto inline-flex min-h-10 items-end pt-4 underline underline-offset-4">Open in Google Maps</a>
            </div>
          </div>
          {s?.deckPdfUrl && <ButtonLink href={s.deckPdfUrl} download className="mt-6" onClick={() => track('deck_download')}>Download deck</ButtonLink>}
        </div>
      </div>
      {testimonials && testimonials.length > 0 && (
        <ul className="mt-24 grid gap-12 md:grid-cols-2">{testimonials.map((t) => <li key={t._id}><blockquote className="text-2xl leading-9">{t.body}</blockquote><p className="meta mt-4 text-muted">{t.clientName}{t.company && `, ${t.company}`}</p></li>)}</ul>
      )}
      {logos && logos.length > 0 && (
        <ul aria-label="Clients" className="mt-24 flex flex-wrap items-center gap-12">{logos.map((l) => <li key={l._id}>{l.logo?.url ? <img src={l.logo.url} alt={l.name} loading="lazy" className="h-10 w-auto" /> : <span className="meta">{l.name}</span>}</li>)}</ul>
      )}
      {faqs && faqs.length > 0 && (
        <div className="mt-24 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-24">
          <h3 className="display text-5xl">Before you ask</h3>
          <div>{faqs.map((f) => (
            <details key={f._id} className="group border-t border-line last:border-b">
              <summary className="flex min-h-14 list-none items-center justify-between gap-4 py-3 text-lg font-semibold">{f.question}<span aria-hidden className="meta text-base group-open:rotate-45">+</span></summary>
              <p className="max-w-[62ch] pb-6 text-muted">{f.answer}</p>
            </details>
          ))}</div>
        </div>
      )}
    </Section>
  )
}
