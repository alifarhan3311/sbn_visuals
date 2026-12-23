import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClass } from '@/components/ui/Button'
import { Icon } from '@/components/ui/icons'
import { PauseButton } from '@/components/ui/PauseButton'
import { GUTTER, Section, WIDE } from '@/components/ui/Section'
import { MediaOffline, Thumb } from '@/components/work/Frame'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects } from '@/hooks/useSite'
import { gsap, useGSAP } from '@/lib/gsap'
import { readIntent, useIntent } from '@/lib/intent'
import { TYPE_LABEL } from '@/lib/labels'
import { useShortlist } from '@/lib/shortlist'
import type { Project, ProjectType } from '@/types/api'

const RATIO_CLASS = { '16:9': 'aspect-video', '9:16': 'aspect-[9/16]' }
export const pill = 'link bracket min-h-11 shrink-0 whitespace-nowrap'
export const isReel = (p: Project) => p.type === 'vertical' || (p.aspectRatios.length > 0 && p.aspectRatios.every((r) => r === '9:16'))
export const typeLine = (p: Project) => `${TYPE_LABEL[p.type]}${p.isPlaceholder ? ' · Demo' : ''}`

export function StarButton({ project, className = '' }: { project: Project; className?: string }) {
  const { ids, toggle } = useShortlist()
  const on = ids.includes(project._id)
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${project.title}${on ? ' from your moodboard' : ' to your moodboard'}`} onClick={() => toggle(project._id)}
      className={`grid size-12 place-items-center bg-night/70 text-snow hover:bg-night aria-pressed:text-safelight ${className}`}>
      <Icon name="heart" />
    </button>
  )
}

export function ProjectCard({ project, ratio, note }: { project: Project; ratio: keyof typeof RATIO_CLASS; note?: string }) {
  const suggest = useIntent((s) => s.suggest)
  return (
    <article className="relative">
      <Link onClick={() => suggest(readIntent(project.type))} to={`/work/${project.slug}`} preventScrollReset className="block">
        <Thumb media={project.reel ?? project.cover} auto className={`ticks ${RATIO_CLASS[ratio]}`} />
        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-6"><h3 className="display text-3xl">{project.title}</h3><p className="bracket text-sm text-muted">{typeLine(project)}</p></div>
        {note && <p className="mt-2 text-base leading-6 text-scope">{note}</p>}
      </Link>
      <StarButton project={project} className="absolute top-3 right-3" />
    </article>
  )
}

const seeIt = (p: Project) => (p.reel?.resourceType === 'video' ? 'Watch the film' : 'See the photos')
const open = (p: Project) => ({ to: `/work/${p.slug}`, preventScrollReset: true, onClick: () => useIntent.getState().suggest(readIntent(p.type)) })

/** One film fills the screen, seen through a viewfinder. The next one slides over it. */
function Scene({ project: p }: { project: Project }) {
  const label = useRef<HTMLSpanElement>(null)
  const media = p.reel ?? p.cover
  const back = media?.resourceType === 'video' ? media.posterUrl : media?.url
  const follow = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse' || !label.current) return
    const box = e.currentTarget.getBoundingClientRect()
    label.current.style.translate = `${e.clientX - box.left - box.width / 2}px ${e.clientY - box.top - box.height / 2}px`
  }
  return (
    <li className="sticky top-0 h-svh min-h-[440px] overflow-hidden bg-ink" onPointerMove={follow}>
      <div data-scene className="absolute inset-0">
      {back && <img src={back} alt="" loading="lazy" className="absolute inset-0 size-full scale-105 object-cover opacity-30 blur-[6px] max-md:hidden" />}
      <Link {...open(p)} className="group absolute inset-0 grid items-center md:grid-cols-[1fr_min(52vw,104svh)_1fr] md:gap-[3vw] md:px-8">
        <h3 className="display z-1 text-[clamp(2.25rem,3.4vw,4rem)] max-md:absolute max-md:inset-x-4 max-md:bottom-36 max-md:text-6xl md:text-right">{p.title}</h3>
        <Thumb media={media} auto className="ticks h-full md:aspect-video md:h-auto"><div aria-hidden className="absolute inset-0 bg-linear-to-t from-ink/85 to-transparent to-50% md:hidden" /></Thumb>
        <p className="display z-1 text-[clamp(1.5rem,2.2vw,2.5rem)] max-md:absolute max-md:inset-x-4 max-md:top-24">{typeLine(p)}</p>
        <span className="pointer-events-none absolute inset-x-4 bottom-20 md:inset-0 md:grid md:place-items-center">
          <span ref={label} className={buttonClass('primary', 'max-md:w-full md:translate-y-[38svh]')}>{seeIt(p)}</span>
        </span>
      </Link>
      <StarButton project={p} className="absolute right-4 bottom-36 md:top-24 md:right-8 md:bottom-auto" />
      </div>
    </li>
  )
}

/** Each scene sinks back and darkens while the next one slides over it. */
function Scenes({ projects }: { projects: Project[] }) {
  const list = useRef<HTMLUListElement>(null)
  const reduced = useReducedMotion()
  useGSAP(() => {
    if (reduced) return
    const items = [...list.current!.children]
    items.slice(1).forEach((next, i) => {
      gsap.to(items[i]!.querySelector('[data-scene]'), { scale: 0.86, opacity: 0.25, ease: 'none', scrollTrigger: { trigger: next, start: 'top bottom', end: 'top top', scrub: true } })
    })
  }, { dependencies: [reduced, projects.map((p) => p._id).join()], revertOnUpdate: true })
  return <ul ref={list} className="mb-16 lg:mb-28">{projects.map((p) => <Scene key={p._id} project={p} />)}</ul>
}

/** A film with its photos beside it. Picking a photo puts it in the frame. */
function Row({ project: p, number }: { project: Project; number: number }) {
  const [still, setStill] = useState<number | null>(null)
  const photos = p.stills.filter((s) => s.url).slice(0, 5)
  return (
    <li className="rule-x grid gap-x-6 gap-y-4 py-8 md:grid-cols-[3rem_clamp(4.5rem,7vw,7.5rem)_minmax(0,1fr)] lg:grid-cols-[4rem_clamp(4.5rem,7vw,7.5rem)_minmax(0,1fr)_minmax(14rem,22vw)] lg:py-12">
      <span aria-hidden className="text-lg text-muted max-md:hidden">[ {String(number).padStart(2, '0')}</span>
      <ul aria-label={`Photos from ${p.title}`} className="stagger flex content-start gap-2 max-md:order-2 md:grid">
        {photos.map((s, i) => (
          <li key={s._id} className="rise max-md:flex-1">
            <button type="button" aria-pressed={still === i} aria-label={`Show photo ${i + 1}`} onClick={() => setStill(still === i ? null : i)} className="block w-full opacity-70 outline-offset-2 hover:opacity-100 aria-pressed:opacity-100 aria-pressed:outline-1 aria-pressed:outline-paper"><img src={s.url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" /></button>
          </li>
        ))}
      </ul>
      <div className="relative">
        <Link {...open(p)} aria-label={`Watch ${p.title}`} className="block"><Thumb media={still === null ? (p.reel ?? p.cover) : photos[still]} auto className="opens ticks aspect-video" /></Link>
        <StarButton project={p} className="absolute top-4 right-4" />
      </div>
      <div className="flex flex-col items-start gap-4 max-lg:order-3 md:max-lg:col-start-3">
        <div className="rise"><h3 className="display text-[clamp(2.25rem,3.2vw,3.5rem)]">{p.title}</h3><p className="bracket mt-1 text-muted">{typeLine(p)}</p></div>
        {p.summary && <p className="rise max-w-[46ch] text-muted">{p.summary}</p>}
        <Link {...open(p)} className={buttonClass('primary', 'lg:mt-auto')}>{seeIt(p)}</Link>
      </div>
    </li>
  )
}

const SCENES = 3
const ROWS = 4
const Grid = ({ items, notes }: { items: Project[]; notes?: Record<string, string> }) => (
  <div className="grid gap-x-4 gap-y-10 md:grid-cols-2">{items.map((p) => <ProjectCard key={p._id} project={p} ratio="16:9" note={notes?.[p._id]} />)}</div>
)

export function Work({ search, results }: { search?: ReactNode; results?: { items: Project[]; reasons: Record<string, string> } | null }) {
  const { data, isPending, isError, refetch } = useProjects()
  const [type, setType] = useState<ProjectType | 'all'>('all')
  const main = useMemo(() => (data?.items ?? []).filter((p) => !isReel(p)), [data])
  const types = [...new Set(main.map((p) => p.type))]
  const shown = main.filter((p) => type === 'all' || p.type === type)
  const everything = type === 'all' && !results

  return (
    <Section
      id="work" title="Selected films" aside={search}
      bleed={(
        <>
          <div className={`${GUTTER} mb-8`}><div className={WIDE}>
            {isPending && <p className="h-96 text-muted" role="status">Loading the work…</p>}
            {isError && <div className="bg-panel p-6"><p>The work did not load.</p><button type="button" className="mt-2 min-h-11 underline" onClick={() => void refetch()}>Try again</button></div>}
            {results && (
              <div className="mb-16" aria-live="polite">
                {results.items.length ? <Grid items={results.items} notes={results.reasons} /> : <p className="text-lg text-muted">Nothing matches that yet. Try fewer words, or send us the idea and we will reply with references.</p>}
              </div>
            )}
            {data && !results && (
              <div className="flex items-center justify-between gap-4">
                <div role="group" aria-label="Filter by type" className="no-bar flex gap-6 overflow-x-auto">
                  {(['all', ...types] as const).map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={pill}>{t === 'all' ? 'All' : TYPE_LABEL[t]}</button>)}
                </div>
                <PauseButton short />
              </div>
            )}
          </div></div>
          {everything && shown.length > 0 && <Scenes projects={shown.slice(0, SCENES)} />}
        </>
      )}
    >
      {data && shown.length === 0 && <MediaOffline className="min-h-48" label="New work is on its way" />}
      {everything
        ? (
          <>
            <ul>{shown.slice(SCENES, SCENES + ROWS).map((p, i) => <Row key={p._id} project={p} number={SCENES + i + 1} />)}</ul>
            {shown.length > SCENES + ROWS && <div className="border-t border-line pt-12"><Grid items={shown.slice(SCENES + ROWS)} /></div>}
          </>
        )
        : !results && <Grid items={shown} />}
    </Section>
  )
}
