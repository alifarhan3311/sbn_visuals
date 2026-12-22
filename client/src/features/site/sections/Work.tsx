import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { HoverScrub, type ScrubTarget } from '@/components/work/HoverScrub'
import { MediaOffline, Thumb } from '@/components/work/Frame'
import { Section } from '@/components/ui/Section'
import { useFinePointer, useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects } from '@/hooks/useSite'
import { clock } from '@/lib/format'
import { TYPE_LABEL } from '@/lib/labels'
import { readIntent, useIntent } from '@/lib/intent'
import { useSequence } from '@/lib/sequence'
import { useShortlist } from '@/lib/shortlist'
import type { Project, ProjectType } from '@/types/api'

const RATIO_CLASS = { '16:9': 'aspect-video', '9:16': 'aspect-[9/16]', '1:1': 'aspect-square' }
const duration = (p: Project) => (p.durationSeconds ? clock(p.durationSeconds) : '—')

export function StarButton({ project, className = '' }: { project: Project; className?: string }) {
  const { ids, toggle } = useShortlist()
  const on = ids.includes(project._id)
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Add'} ${project.title} ${on ? 'from' : 'to'} moodboard`} onClick={() => toggle(project._id)}
      className={`grid size-10 place-items-center text-lg text-muted hover:text-paper aria-pressed:text-paper ${className}`}>
      {on ? '★' : '☆'}
    </button>
  )
}

export function ProjectCard({ project, ratio, note }: { project: Project; ratio: keyof typeof RATIO_CLASS; note?: string }) {
  const suggest = useIntent((s) => s.suggest)
  return (
    <article className="group relative">
      <Link onClick={() => suggest(readIntent(project.type))} to={`/work/${project.slug}`} preventScrollReset data-cursor="bracket" className="block">
        <Thumb media={project.cover ?? project.reel} className={RATIO_CLASS[ratio]} />
        <div className="mt-3 pr-10">
          <h3 className="text-lg leading-6 font-semibold">{project.title}</h3>
          <p className="meta mt-1 text-muted">{TYPE_LABEL[project.type]} · {duration(project)}{project.isPlaceholder && ' · DEMO'}</p>
          {note && <p className="mt-2 text-sm leading-5 text-scope">{note}</p>}
        </div>
      </Link>
      <StarButton project={project} className="absolute right-0 bottom-0" />
    </article>
  )
}

const COLS = 'grid-cols-[1fr_auto] md:grid-cols-[4.5rem_minmax(0,2fr)_minmax(0,1.3fr)_8rem_6rem_4rem]'

function Bin({ projects }: { projects: Project[] }) {
  const target = useRef<ScrubTarget | null>(null)
  const canScrub = useFinePointer() && !useReducedMotion()
  const rect = useRef<DOMRect | null>(null)
  const suggest = useIntent((s) => s.suggest)
  return (
    <div onPointerLeave={() => { target.current = null }}>
      <div aria-hidden className={`meta hidden border-b border-line py-2 pr-12 text-muted md:grid ${COLS} gap-4`}>
        <span>ID</span><span>NAME</span><span>CLIENT</span><span>TYPE</span><span>DURATION</span><span>YEAR</span>
      </div>
      <ul>
        {projects.map((project, i) => {
          const media = project.reel ?? project.cover
          return (
            <li key={project._id} className="relative border-b border-line">
              <Link
                to={`/work/${project.slug}`} preventScrollReset data-cursor="bracket" data-project={project._id}
                onClick={() => suggest(readIntent(project.type))}
                onPointerEnter={(e) => { rect.current = e.currentTarget.getBoundingClientRect() }}
                onPointerMove={(e) => {
                  const r = rect.current
                  if (!canScrub || !media || !r || e.pointerType !== 'mouse') return
                  target.current = { media, x: e.clientX, y: e.clientY, ratio: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) }
                }}
                className={`meta grid min-h-14 items-center gap-4 py-3 pr-12 hover:bg-panel ${COLS}`}
              >
                <span className="hidden text-muted md:block">A{String(i + 1).padStart(3, '0')}</span>
                <span className="font-sans text-xl leading-6 font-semibold">{project.title}<span className="meta mt-1 block font-normal text-muted md:hidden">{TYPE_LABEL[project.type]} · {project.year}</span></span>
                <span className="hidden truncate text-muted md:block">{project.clientName ?? '—'}</span>
                <span className="hidden md:block">{TYPE_LABEL[project.type]}</span>
                <span>{duration(project)}</span>
                <span className="hidden md:block">{project.year ?? '—'}</span>
              </Link>
              <StarButton project={project} className="absolute top-1/2 right-0 -translate-y-1/2" />
            </li>
          )
        })}
      </ul>
      {canScrub && <HoverScrub target={target} />}
    </div>
  )
}

const toggle = 'meta h-10 px-3 text-muted hover:text-paper aria-pressed:bg-paper aria-pressed:text-ink'

export function Work({ search, results }: { search?: ReactNode; results?: { items: Project[]; reasons: Record<string, string> } | null }) {
  const { data, isPending, isError, refetch } = useProjects()
  const [view, setView] = useState<'bin' | 'grid'>('bin')
  const [type, setType] = useState<ProjectType | 'all'>('all')
  const aspect = useSequence((s) => s.aspect)
  const all = data?.items ?? []
  const types = useMemo(() => [...new Set(all.map((p) => p.type))], [all])
  const main = all.filter((p) => (type === 'all' ? p.type !== 'vertical' : p.type === type))
  const vertical = all.filter((p) => p.type === 'vertical' || p.aspectRatios.every((r) => r === '9:16'))

  return (
    <Section id="work" label="C02_WORK" title={['Selected', 'work']} aside={search}>
      {isPending && <div className="h-96" aria-busy="true"><p className="meta text-muted" role="status">Loading bin…</p></div>}
      {isError && <div className="border border-line p-6"><p>The work list did not load.</p><button type="button" className="meta mt-3 h-10 underline" onClick={() => void refetch()}>Try again</button></div>}
      {results && (
        <div className="mb-24" aria-live="polite">
          {results.items.length
            ? <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{results.items.map((p) => <ProjectCard key={p._id} project={p} ratio={aspect} note={results.reasons[p._id]} />)}</div>
            : <p className="text-lg text-muted">Nothing in the bin matches that yet. Try fewer words, or send us the idea and we will reply with references.</p>}
        </div>
      )}
      {data && (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div role="group" aria-label="Filter by type" className="flex flex-wrap border border-line">
              {(['all', ...types] as const).map((t) => (
                <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={toggle}>{t === 'all' ? 'ALL' : TYPE_LABEL[t].toUpperCase()}</button>
              ))}
            </div>
            <div role="group" aria-label="View" className="flex border border-line">
              {(['bin', 'grid'] as const).map((v) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={toggle}>{v.toUpperCase()}</button>)}
            </div>
          </div>
          {main.length === 0 && <MediaOffline className="aspect-[4/1] min-h-40" label="BIN EMPTY" />}
          {main.length > 0 && (view === 'bin'
            ? <Bin projects={main} />
            : <div className={`grid gap-x-6 gap-y-10 ${aspect === '16:9' ? 'sm:grid-cols-2' : 'grid-cols-2 lg:grid-cols-4'}`}>{main.map((p) => <ProjectCard key={p._id} project={p} ratio={aspect} />)}</div>)}
          {vertical.length > 0 && type === 'all' && (
            <div className="mt-24 grid gap-8 lg:grid-cols-[1fr_3fr]">
              <div>
                <h3 className="display text-5xl">Vertical</h3>
                <p className="mt-4 max-w-[32ch] text-muted">Reels and shorts, framed for 9:16 on set.</p>
              </div>
              <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3">{vertical.map((p) => <ProjectCard key={p._id} project={p} ratio="9:16" />)}</div>
            </div>
          )}
        </>
      )}
    </Section>
  )
}
