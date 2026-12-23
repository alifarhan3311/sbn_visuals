import { Section } from '@/components/ui/Section'
import { useSettings } from '@/hooks/useSite'

const STEPS = [
  ['Plan', 'We lock the idea, the shot list, the locations and the date with you.'],
  ['Shoot', 'A small crew that knows the plan. You see frames on the monitor as we go.'],
  ['Edit', 'The first cut lands on your private page. You comment on the exact moment.'],
  ['Grade', 'Sadiq grades every project himself, so the colour feels like you.'],
  ['Deliver', 'Every version you need, ready to post, screen or keep.'],
] as const

/** Five frames on a strip of film, printed over pictures from the gallery. */
export function Process() {
  const { data: s } = useSettings()
  const pictures = [...(s?.galleryCorporate ?? []), ...(s?.galleryWedding ?? [])].filter((m) => m.resourceType === 'image' && m.url)
  return (
    <Section
      id="process" title="How it works"
      bleed={(
        <ol className="film row-view stagger no-bar flex snap-x gap-1 overflow-x-auto" tabIndex={0} aria-label="Five steps">
          {STEPS.map(([name, copy], i) => (
            <li key={name} className="frame relative flex min-h-[min(34rem,70svh)] w-[78vw] max-w-[340px] shrink-0 snap-center flex-col justify-end overflow-hidden bg-panel p-5 lg:w-auto lg:max-w-none lg:flex-1 lg:basis-0">
              {pictures[i] && <img src={pictures[i].url} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />}
              <div aria-hidden className="absolute inset-0 bg-linear-to-t from-ink from-25% to-ink/20" />
              <h3 className="display relative text-6xl">{name}</h3><p className="relative mt-3 min-h-20">{copy}</p>
            </li>
          ))}
        </ol>
      )}
    />
  )
}
