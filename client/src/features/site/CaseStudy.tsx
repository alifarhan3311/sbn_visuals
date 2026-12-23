import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ButtonLink } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { GradeSlider } from '@/components/work/GradeSlider'
import { Player } from '@/components/work/Player'
import { GUTTER } from '@/components/ui/Section'
import { useProjects } from '@/hooks/useSite'
import { MediaOffline } from '@/components/work/Frame'
import { track } from '@/lib/analytics'
import { api, ApiError } from '@/lib/api'
import { goToClip } from '@/lib/sequence'
import { TYPE_LABEL } from '@/lib/labels'
import type { Project } from '@/types/api'
import { absoluteUrl, Seo } from './Seo'
import { ProjectCard, StarButton } from './sections/Work'

/** Full-bleed overlay at /work/:slug, so every case study has its own address. */
export function CaseStudy() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { data: p, error } = useQuery({ queryKey: ['public', 'project', slug], queryFn: () => api.get<Project>(`/public/projects/${encodeURIComponent(slug)}`) })
  const { data: all } = useProjects()
  const rest = (all?.items ?? []).filter((x) => x.slug !== slug)
  const more = [...rest.filter((x) => x.type === p?.type), ...rest.filter((x) => x.type !== p?.type)].slice(0, 3)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => { top.current?.closest('dialog')?.scrollTo(0, 0) }, [slug])
  const close = () => navigate('/', { preventScrollReset: true })

  useEffect(() => {
    if (p) track('work_open', { projectId: p._id })
  }, [p])

  return (
    <Dialog label={p?.title ?? 'Case study'} onClose={close} className="full h-dvh w-screen !bg-ink">
      <div aria-hidden className="shutter pointer-events-none fixed inset-0 z-50 grid grid-cols-6">{Array.from({ length: 6 }, (_, i) => <span key={i} style={{ animationDelay: `${i * 60}ms` }} />)}</div>
      <div ref={top} className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-ink pl-4 sm:pl-6">
        <p className="meta truncate text-muted">{p ? `${TYPE_LABEL[p.type]} · ${p.year ?? ''}${p.isPlaceholder ? ' · Demo' : ''}` : 'Project'}</p>
        <div className="flex items-center">{p && <StarButton project={p} />}<CloseButton onClose={close} /></div>
      </div>
      {error && (
        <div className="grid min-h-[70dvh] place-items-center p-6 text-center">
          <div>
            <p className="display text-5xl">{(error as ApiError).status === 404 ? 'Project not found' : 'This did not load'}</p>
            <button type="button" onClick={close} className="meta mt-6 h-10 underline">Back to the work</button>
          </div>
        </div>
      )}
      {!p && !error && <MediaOffline className="m-6 aspect-video" label="Loading…" />}
      {p && (
        <article key={p._id}>
          <Seo
            title={p.seo?.title || `${p.title} | SBN Visuals`} description={p.seo?.description || p.summary} path={`/work/${p.slug}`} noindex={p.isPlaceholder}
            image={p.seo?.ogImage?.url ?? p.cover?.posterUrl ?? p.reel?.posterUrl}
            jsonLd={p.reel?.resourceType === 'video' && !p.isPlaceholder ? {
              '@context': 'https://schema.org', '@type': 'VideoObject', name: p.title, description: p.summary || p.title,
              thumbnailUrl: absoluteUrl(p.reel.posterUrl), contentUrl: absoluteUrl(p.reel.url), uploadDate: p.createdAt,
              duration: p.durationSeconds ? `PT${Math.round(p.durationSeconds)}S` : undefined,
            } : undefined}
          />
          <Player media={p.reel ?? p.cover} title={p.title} autoPlay className="h-[76dvh]" />
          <div className={`mx-auto grid max-w-[1720px] gap-10 py-12 lg:grid-cols-[2fr_1fr] lg:gap-16 lg:py-24 ${GUTTER}`}>
            <div>
              <h2 className="display text-[clamp(4rem,11vw,12rem)]">{p.title}</h2>
              {p.summary && <p className="mt-5 max-w-[54ch] text-lg">{p.summary}</p>}
              {p.brief && <p className="mt-4 max-w-[62ch] text-muted">{p.brief}</p>}
              <ButtonLink href="/#export" onClick={(e) => { e.preventDefault(); close(); setTimeout(() => goToClip('export'), 60) }} variant="primary" className="mt-8">Book one like this</ButtonLink>
            </div>
            <dl className="grid content-start gap-y-3">
              {([['Client', p.clientName], ['Role', p.role.join(', ')], ['Format', p.aspectRatios.join(', ')], ...p.credits.map((c) => [c.role, c.name] as const)] as const).filter(([, v]) => v).map(([k, v]) => (
                <div key={`${k}${v}`} className="grid grid-cols-[8rem_1fr] gap-4 border-t border-line pt-3"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
          {p.stills.length > 0 && (
            <ul aria-label="Photos" className={`mx-auto max-w-[1720px] columns-1 gap-4 pb-12 sm:columns-2 ${p.stills.length > 2 && p.stills.length !== 4 ? 'lg:columns-3' : ''} ${GUTTER}`}>
              {p.stills.map((s) => <li key={s._id} className="mb-4 break-inside-avoid"><img src={s.url} alt={s.alt ?? ''} width={s.width} height={s.height} loading="lazy" className="h-auto w-full " /></li>)}
            </ul>
          )}
          {p.grade?.before?.url && p.grade.after?.url && (
            <div className={`mx-auto max-w-[1720px] pb-16 ${GUTTER}`}><h3 className="display mb-6 text-[clamp(2.5rem,5vw,5rem)]">Before and after colour</h3><GradeSlider before={p.grade.before} after={p.grade.after} /></div>
          )}
          {more.length > 0 && (
            <div className="border-t border-dashed border-line py-16"><div className={`mx-auto max-w-[1720px] ${GUTTER}`}>
              <h3 className="display mb-6 text-[clamp(2.5rem,5vw,5rem)]">Watch next</h3>
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{more.map((m, i) => <div key={m._id} className={i === 2 ? 'max-lg:hidden' : ''}><ProjectCard project={m} ratio="16:9" /></div>)}</div>
            </div></div>
          )}
        </article>
      )}
    </Dialog>
  )
}
