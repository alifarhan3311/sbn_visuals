import { Section } from '@/components/ui/Section'

const STEPS = [
  ['Plan', 'We lock the idea, the shot list, the locations and the date with you.'],
  ['Shoot', 'A small crew that knows the plan. You see frames on the monitor as we go.'],
  ['Edit', 'The first cut lands on your private page. You comment on the exact moment.'],
  ['Grade', 'Sadiq grades every project himself, so the colour feels like you.'],
  ['Deliver', 'Every version you need, ready to post, screen or keep.'],
] as const

export function Process() {
  return (
    <Section id="process" title="How it works" field="on-paper">
      <ol className="no-bar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:grid-cols-5 lg:gap-4 lg:px-0" tabIndex={0} aria-label="Five steps">
        {STEPS.map(([name, copy]) => (
          <li key={name} className="flex min-h-60 w-[72vw] max-w-[300px] shrink-0 snap-center flex-col justify-between rounded-[28px] bg-panel p-6 lg:w-auto lg:max-w-none">
            <h3 className="display text-[clamp(1.750rem,2.400vw,2.500rem)]">{name}</h3><p className="mt-8">{copy}</p>
          </li>
        ))}
      </ol>
    </Section>
  )
}
