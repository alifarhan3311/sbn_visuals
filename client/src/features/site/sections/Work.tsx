import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '@/components/ui/icons'
import { Section } from '@/components/ui/Section'
import { MediaOffline, Thumb } from '@/components/work/Frame'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects } from '@/hooks/useSite'
import { readIntent, useIntent } from '@/lib/intent'
import { TYPE_LABEL } from '@/lib/labels'
import { usePlayback } from '@/lib/playback'
import { useShortlist } from '@/lib/shortlist'
import type { Project, ProjectType } from '@/types/api'

const RATIO_CLASS = { '16:9': 'aspect-video', '9:16': 'aspect-[9/16]' }
export const pill = 'min-h-11 shrink-0 rounded-full border border-line px-5 text-base font-semibold whitespace-nowrap hover:border-paper aria-pressed:border-paper aria-pressed:bg-paper aria-pressed:text-ink'
export const isReel = (p: Project) => p.type === 'vertical' || (p.aspectRatios.length > 0 && p.aspectRatios.every((r) => r === '9:16'))
export const typeLine = (p: Project) => `${TYPE_LABEL[p.type]}${p.isPlaceholder ? ' · Demo' : ''}`

export function StarButton({ project, className = '' }: { project: Project; className?: string }) {
  const { ids, toggle } = useShortlist()
  const on = ids.includes(project._id)
  return (
    <button type="button" aria-pressed={on} aria-label={`${on ? 'Remove' : 'Save'} ${project.title}${on ? ' from your moodboard' : ' to your moodboard'}`} onClick={() => toggle(project._id)}
      className={`grid size-12 place-items-center rounded-full bg-night/70 text-snow hover:bg-night aria-pressed:text-pink ${className}`}>
      <Icon name="heart" />
    </button>
  )
}

export function ProjectCard({ project, ratio, note }: { project: Project; ratio: keyof typeof RATIO_CLASS; note?: string }) {
  const suggest = useIntent((s) => s.suggest)
  return (
    <article className="relative">
      <Link onClick={() => suggest(readIntent(project.type))} to={`/work/${project.slug}`} preventScrollReset className="block">
        <Thumb media={project.cover ?? project.reel} className={`${RATIO_CLASS[ratio]} rounded-3xl`} />
        <h3 className="mt-3 text-xl leading-7 font-bold">{project.title}</h3>
        <p className="text-base text-muted">{typeLine(project)}</p>
        {note && <p className="mt-2 text-base leading-6 text-scope">{note}</p>}
      </Link>
      <StarButton project={project} className="absolute top-3 right-3" />
    </article>
  )
}

/** Columns out of 12: one wide, then pairs that swap sides. The end never leaves a hole or two wide ones in a row. */
const spans = (n: number) => Array.from({ length: n }, (_, i) => {
  const place = i % 5
  if (n % 5 === 2 && i >= n - 2) return place === 0 ? 7 : 5
  if (place === 0 || (i === n - 1 && (place === 1 || place === 3))) return 12
  return place === 1 || place === 4 ? 7 : 5
})
const WIDTH: Record<number, string> = { 12: 'md:col-span-12 md:h-[min(46vw,760px)]', 7: 'md:col-span-7 md:h-[min(36vw,600px)]', 5: 'md:col-span-5 md:h-[min(36vw,600px)]' }

function Tile({ project, span }: { project: Project; span: number }) {
  const suggest = useIntent((s) => s.suggest)
  return (
    <li className={`group relative h-[118vw] max-h-[78svh] md:max-h-none ${WIDTH[span]}`}>
      <Link to={`/work/${project.slug}`} preventScrollReset onClick={() => suggest(readIntent(project.type))} className="block h-full rounded-[28px]">
        <Thumb media={project.reel ?? project.cover} auto className="h-full rounded-[28px]">
          <div aria-hidden className="absolute inset-0 bg-linear-to-t from-night/85 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 sm:p-7">
            <div>
              <h3 className={`display ${span === 12 ? 'text-[clamp(2rem,5vw,4.500rem)]' : 'text-[clamp(1.750rem,3vw,2.750rem)]'}`}>{project.title}</h3>
              <p className="mt-2 text-base">{typeLine(project)}</p>
            </div>
            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-full bg-snow text-night transition group-hover:scale-115 group-hover:bg-pink"><Icon name="play" className="size-6" /></span>
          </div>
        </Thumb>
      </Link>
      <StarButton project={project} className="absolute top-4 right-4" />
    </li>
  )
}

export function Work({ search, results }: { search?: ReactNode; results?: { items: Project[]; reasons: Record<string, string> } | null }) {
  const { data, isPending, isError, refetch } = useProjects()
  const [type, setType] = useState<ProjectType | 'all'>('all')
  const reduced = useReducedMotion()
  const { paused, toggle } = usePlayback()
  const main = useMemo(() => (data?.items ?? []).filter((p) => !isReel(p)), [data])
  const types = [...new Set(main.map((p) => p.type))]
  const shown = main.filter((p) => type === 'all' || p.type === type)
  const layout = spans(shown.length)

  return (
    <Section id="work" title="Our work" aside={search}>
      {isPending && <p className="h-96 text-muted" role="status">Loading the work…</p>}
      {isError && <div className="rounded-3xl bg-panel p-6"><p>The work did not load.</p><button type="button" className="mt-2 min-h-11 underline" onClick={() => void refetch()}>Try again</button></div>}
      {results && (
        <div className="mb-16" aria-live="polite">
          {results.items.length
            ? <div className="grid gap-x-5 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{results.items.map((p) => <ProjectCard key={p._id} project={p} ratio="16:9" note={results.reasons[p._id]} />)}</div>
            : <p className="text-lg text-muted">Nothing matches that yet. Try fewer words, or send us the idea and we will reply with references.</p>}
        </div>
      )}
      {data && (
        <>
          <div className="mb-6 flex items-center justify-between gap-4">
            <div role="group" aria-label="Filter by type" className="no-bar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              {(['all', ...types] as const).map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={pill}>{t === 'all' ? 'All' : TYPE_LABEL[t]}</button>)}
            </div>
            {!reduced && <button type="button" onClick={toggle} className="hidden min-h-11 items-center gap-2 text-base font-semibold text-muted hover:text-paper md:flex"><Icon name={paused ? 'play' : 'pause'} />{paused ? 'Play videos' : 'Pause videos'}</button>}
          </div>
          {shown.length === 0
            ? <MediaOffline className="min-h-48 rounded-3xl" label="New work is on its way" />
            : <ul className="grid gap-3 md:grid-cols-12 md:gap-4">{shown.map((p, i) => <Tile key={p._id} project={p} span={layout[i]!} />)}</ul>}
        </>
      )}
    </Section>
  )
}
