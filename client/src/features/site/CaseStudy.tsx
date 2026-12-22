import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ButtonLink } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { GradeSlider } from '@/components/work/GradeSlider'
import { Player } from '@/components/work/Player'
import { MediaOffline } from '@/components/work/Frame'
import { track } from '@/lib/analytics'
import { api, ApiError } from '@/lib/api'
import { TYPE_LABEL } from '@/lib/labels'
import type { Project } from '@/types/api'
import { absoluteUrl, Seo } from './Seo'
import { StarButton } from './sections/Work'

/** Full-bleed overlay at /work/:slug, so every case study has its own address. */
export function CaseStudy() {
  const { slug = '' } = useParams()
  const navigate = useNavigate()
  const { data: p, error } = useQuery({ queryKey: ['public', 'project', slug], queryFn: () => api.get<Project>(`/public/projects/${encodeURIComponent(slug)}`) })
  const close = () => navigate('/', { preventScrollReset: true })

  useEffect(() => {
    if (p) track('work_open', { projectId: p._id })
  }, [p])

  return (
    <Dialog label={p?.title ?? 'Case study'} onClose={close} className="h-dvh w-screen">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-panel pl-4 sm:pl-6">
        <p className="meta truncate text-muted">{p ? `${TYPE_LABEL[p.type]} · ${p.year ?? ''}${p.isPlaceholder ? ' · DEMO ENTRY' : ''}` : 'CASE STUDY'}</p>
        <div className="flex items-center">{p && <StarButton project={p} />}<CloseButton onClose={close} /></div>
      </div>
      {error && (
        <div className="grid min-h-[70dvh] place-items-center p-6 text-center">
          <div>
            <p className="display text-5xl">{(error as ApiError).status === 404 ? 'Clip not found' : 'Clip did not load'}</p>
            <button type="button" onClick={close} className="meta mt-6 h-10 underline">Back to the work</button>
          </div>
        </div>
      )}
      {!p && !error && <MediaOffline className="m-6 aspect-video" label="LOADING CLIP…" />}
      {p && (
        <article>
          <Seo
            title={p.seo?.title || `${p.title} | SBN Visuals`} description={p.seo?.description || p.summary} path={`/work/${p.slug}`} noindex={p.isPlaceholder}
            image={p.seo?.ogImage?.url ?? p.cover?.posterUrl ?? p.reel?.posterUrl}
            jsonLd={p.reel?.resourceType === 'video' && !p.isPlaceholder ? {
              '@context': 'https://schema.org', '@type': 'VideoObject', name: p.title, description: p.summary || p.title,
              thumbnailUrl: absoluteUrl(p.reel.posterUrl), contentUrl: absoluteUrl(p.reel.url), uploadDate: p.createdAt,
              duration: p.durationSeconds ? `PT${Math.round(p.durationSeconds)}S` : undefined,
            } : undefined}
          />
          <Player media={p.reel ?? p.cover} title={p.title} autoPlay className="h-[72dvh]" />
          <div className="mx-auto grid max-w-[1400px] gap-12 px-4 py-16 sm:px-6 lg:grid-cols-[2fr_1fr] lg:px-12">
            <div>
              <h2 className="display text-[clamp(2.75rem,7vw,6rem)]">{p.title}</h2>
              {p.summary && <p className="mt-6 max-w-[54ch] text-xl leading-8">{p.summary}</p>}
              {p.brief && <><h3 className="meta mt-10 text-muted">BRIEF</h3><p className="mt-2 max-w-[62ch]">{p.brief}</p></>}
            </div>
            <dl className="meta grid content-start gap-y-3 border-t border-line pt-4">
              {([['CLIENT', p.clientName], ['ROLE', p.role.join(', ')], ['FORMATS', p.aspectRatios.join(' / ')]] as const).filter(([, v]) => v).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[6rem_1fr] gap-4"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>
              ))}
              {p.credits.map((c) => <div key={c.name + c.role} className="grid grid-cols-[6rem_1fr] gap-4"><dt className="text-muted uppercase">{c.role.split(' / ')[0]}</dt><dd>{c.name}</dd></div>)}
            </dl>
          </div>
          {p.grade?.before?.url && p.grade.after?.url && (
            <div className="mx-auto max-w-[1400px] px-4 pb-16 sm:px-6 lg:px-12"><h3 className="display mb-6 text-4xl">The grade</h3><GradeSlider before={p.grade.before} after={p.grade.after} /></div>
          )}
          {p.stills.length > 0 && (
            <ul aria-label="Stills" className="flex snap-x gap-3 overflow-x-auto px-4 pb-16 sm:px-6 lg:px-12" tabIndex={0}>
              {p.stills.map((s) => <li key={s._id} className="w-[min(80vw,640px)] shrink-0 snap-start"><img src={s.url} alt={s.alt ?? ''} width={s.width} height={s.height} loading="lazy" className="aspect-video w-full object-cover" /></li>)}
            </ul>
          )}
          <div className="border-t border-line px-4 py-16 text-center sm:px-6"><ButtonLink href="/#export" variant="solid">Start a project like this</ButtonLink></div>
        </article>
      )}
    </Dialog>
  )
}
