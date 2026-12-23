import { useIsFetching } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Outlet, useLocation, useMatch } from 'react-router'
import { GUTTER } from '@/components/ui/Section'
import { useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { goToClip, useSequence } from '@/lib/sequence'
import { Assist } from '@/features/ai/Assist'
import { WorkSearch, type SearchResults } from '@/features/ai/WorkSearch'
import { intentOnArrival, useIntent } from '@/lib/intent'
import { FloatingActions } from './Overlays'
import { absoluteUrl, Seo, SITE } from './Seo'
import { Slate } from './Slate'
import { SiteLayout } from './SiteLayout'
import { Export } from './sections/Export'
import { Gallery } from './sections/Gallery'
import { Hero } from './sections/Hero'
import { Process } from './sections/Process'
import { Reels } from './sections/Reels'
import { Services } from './sections/Services'
import { Studio } from './sections/Studio'
import { Work } from './sections/Work'

const DEFAULT_ORDER = ['hero', 'work', 'gallery', 'services', 'process', 'studio', 'export']

function Footer() {
  const { data } = useSettings()
  return (
    <footer className={`${GUTTER} overflow-hidden pt-16 pb-24`}>
      <div className="mx-auto max-w-[1520px]">
        <p className="display text-[min(12.400vw,13rem)] whitespace-nowrap">SBN Visuals</p>
        <div className="mt-8 flex flex-wrap justify-between gap-x-10 gap-y-4 text-muted">
          <p>© {new Date().getFullYear()} {data?.brandName ?? 'SBN Visuals'}, Karachi</p>
          {data && <p className="flex flex-wrap gap-x-6"><a href={`tel:+${data.whatsapp}`} className="hover:text-paper">{data.phone}</a><a href={`mailto:${data.email}`} className="hover:text-paper">{data.email}</a></p>}
          {data && data.socials.length > 0 && <ul className="flex gap-6">{data.socials.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer" className="hover:text-paper">{s.platform}</a></li>)}</ul>}
        </div>
      </div>
    </footer>
  )
}

export default function SitePage() {
  const { data: settings } = useSettings()
  const [results, setResults] = useState<SearchResults | null>(null)
  const adapted = useIntent((s) => !s.dismissed) ? intentOnArrival : null
  const onCase = useMatch('/work/:slug')
  const { hash } = useLocation()
  const ready = useSequence((s) => s.clips.length > 0)

  useEffect(() => track('page_view'), [])
  // A link such as /?service=x#export has to wait for the content above the target, or it lands short.
  const loading = useIsFetching({ queryKey: ['public'] }) > 0
  const landed = useRef(false)
  useEffect(() => {
    if (!ready || loading || landed.current) return
    landed.current = true
    if (hash.length < 2) return
    // Pinning adds height a moment after the content arrives: go once the page stops growing.
    let height = 0
    const timer = setInterval(() => {
      const next = document.documentElement.scrollHeight
      if (next === height) { clearInterval(timer); goToClip(hash.slice(1)) }
      height = next
    }, 150)
  }, [ready, loading, hash])

  if (settings?.maintenanceMode) return <Slate title="Back after the cut" text={`We are updating the site. Reach us at ${settings.phone} or ${settings.email}.`} />

  const start = () => { goToClip('export'); if (settings?.aiEnabled) window.dispatchEvent(new Event('sbn:brief')) }
  const sections: Record<string, ReactNode> = {
    hero: <Hero onStart={start} />, work: <><Work search={<WorkSearch results={results} onResults={setResults} />} results={results} /><Reels /></>, gallery: <Gallery />, services: <Services />, process: <Process />, studio: <Studio />, export: <Export><Assist /></Export>,
  }
  const base = settings?.sectionOrder?.length ? settings.sectionOrder : DEFAULT_ORDER
  // Someone who came for a specific service sees services straight after the hero.
  const order = adapted && ['product', 'wedding', 'corporate', 'event'].includes(adapted) ? ['hero', 'services', ...base.filter((k) => k !== 'hero' && k !== 'services')] : base
  return (
    <SiteLayout>
      {!onCase && (
        <Seo
          title={settings?.seo?.title || 'SBN Visuals | Visual production agency, Karachi'} description={settings?.seo?.description} path="/" image={settings?.seo?.ogImage?.url ?? '/og.jpg'}
          jsonLd={settings && {
            '@context': 'https://schema.org', '@type': 'LocalBusiness', name: settings.brandName, url: SITE, telephone: `+${settings.whatsapp}`, email: settings.email,
            image: absoluteUrl(settings.showreel?.posterUrl), founder: { '@type': 'Person', name: settings.ownerName }, hasMap: settings.mapsUrl,
            address: { '@type': 'PostalAddress', streetAddress: settings.address, addressLocality: 'Karachi', addressCountry: 'PK' },
            ...(settings.geo?.lat && settings.geo.lng ? { geo: { '@type': 'GeoCoordinates', latitude: settings.geo.lat, longitude: settings.geo.lng } } : {}),
            sameAs: settings.socials.map((s) => s.url),
          }}
        />
      )}
      {settings?.announcement?.isActive && settings.announcement.text && (
        <p className="absolute inset-x-0 top-20 z-10 bg-pink px-6 py-2 text-center font-semibold text-night">
          {settings.announcement.href ? <a href={settings.announcement.href} className="underline">{settings.announcement.text}</a> : settings.announcement.text}
        </p>
      )}
      {order.filter((key) => settings?.sectionVisibility?.[key] !== false).map((key) => <div key={key}>{sections[key]}</div>)}
      <Footer />
      <FloatingActions />
      <Outlet />
    </SiteLayout>
  )
}
