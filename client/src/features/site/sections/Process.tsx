import { useRef } from 'react'
import { useMediaQuery, useReducedMotion } from '@/hooks/useMediaQuery'
import { gsap, useGSAP } from '@/lib/gsap'

const STEPS = [
  ['Pre-pro', 'We lock the idea, the shot list, the locations and the date. Nobody improvises the plan on set.', 'Brief, treatment, shot list, call sheet'],
  ['Shoot', 'A small crew that knows the plan. You see frames on the monitor as we go.', 'Camera, light, sound, direction'],
  ['Edit', 'First cut lands in your private review room. You comment on the exact frame.', 'Assembly, rough cut, sound'],
  ['Grade', 'Sadiq grades every project himself. This is where it starts to look like you meant it.', 'Balance, look, skin, match'],
  ['Deliver', 'Every version you need, named properly, ready to post or broadcast.', '4K, 1080, vertical, subtitles'],
] as const

export function Process() {
  const root = useRef<HTMLElement>(null)
  const track = useRef<HTMLOListElement>(null)
  const horizontal = useMediaQuery('(min-width: 1024px) and (min-height: 600px)') && !useReducedMotion()

  useGSAP(() => {
    if (!horizontal) return
    const distance = () => track.current!.scrollWidth - window.innerWidth
    const timeline = gsap.timeline({
      scrollTrigger: { trigger: root.current, start: 'top top', end: () => `+=${distance()}`, pin: true, scrub: true, invalidateOnRefresh: true },
    })
    timeline.to(track.current, { x: () => -distance(), ease: 'none', duration: 5 }, 0)
    gsap.utils.toArray<HTMLElement>('[data-fill]', root.current).forEach((fill, i) => {
      timeline.fromTo(fill, { scaleX: 0 }, { scaleX: 1, ease: 'none', duration: 1 }, i)
      timeline.fromTo(`[data-key="${i}"]`, { rotate: 45, scale: 0.6 }, { rotate: 225, scale: 1, ease: 'none', duration: 0.4 }, i + 0.6)
    })
  }, { scope: root, dependencies: [horizontal], revertOnUpdate: true })

  return (
    // The outer section keeps its measured height while GSAP pins the inner one.
    <section id="process" data-clip="C05_PROCESS" tabIndex={-1} aria-labelledby="process-title" className="border-t border-line">
      <section ref={root} className={horizontal ? 'flex h-screen flex-col overflow-hidden pt-[calc(var(--hud-h)+48px)] pb-[calc(var(--timeline-h)+32px)]' : 'px-4 py-24 sm:px-6'}>
        <div className={horizontal ? 'px-12' : ''}>
          <p className="meta mb-6 text-muted">C05_PROCESS</p>
          <h2 id="process-title" className="display text-[clamp(3rem,7vw,6.5rem)]">Five cuts to final</h2>
        </div>
        <ol ref={track} className={horizontal ? 'mt-auto flex w-max pl-12' : 'mt-12 grid gap-1'}>
          {STEPS.map(([name, copy, output], i) => (
            <li key={name} className={`relative border border-line bg-panel ${horizontal ? 'mr-1 flex h-[46vh] w-[44vw] flex-col p-8' : 'p-6'}`}>
              <div className="flex items-start justify-between gap-6">
                <h3 className="display text-[clamp(2.5rem,5vw,5rem)]">{name}</h3>
                <span aria-hidden data-key={i} className="mt-3 size-4 shrink-0 rotate-45 border border-paper" />
              </div>
              <p className="mt-4 max-w-[44ch] text-lg leading-7">{copy}</p>
              <p className="meta mt-auto pt-6 text-muted">{output}</p>
              <span aria-hidden className="absolute inset-x-0 bottom-0 h-1 bg-line">
                <span data-fill className="block h-full origin-left bg-paper" />
              </span>
            </li>
          ))}
        </ol>
      </section>
    </section>
  )
}
