import { useRef } from 'react'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { gsap, useGSAP } from '@/lib/gsap'

/** Heading uncovered by a red block that sweeps across each line. */
export function Lines({ lines, as: Tag = 'h2', className = '' }: { lines: string[]; as?: 'h1' | 'h2' | 'h3'; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()
  useGSAP(() => {
    if (reduced) return
    const all = (name: string) => ref.current!.querySelectorAll(`[data-${name}]`)
    gsap.timeline({ scrollTrigger: { trigger: ref.current, start: 'top 88%', once: true } })
      .fromTo(all('block'), { scaleX: 0, transformOrigin: 'left' }, { scaleX: 1, duration: 0.4, ease: 'power3.inOut', stagger: 0.1 })
      .from(all('line'), { autoAlpha: 0, duration: 0.01, stagger: 0.1 }, 0.4)
      .set(all('block'), { transformOrigin: 'right' }, 0.42)
      .to(all('block'), { scaleX: 0, duration: 0.5, ease: 'power3.inOut', stagger: 0.1 }, 0.44)
  }, { dependencies: [reduced, lines.join()], revertOnUpdate: true })
  return (
    <Tag ref={ref} className={`display ${className}`}>
      {lines.map((line, i) => (
        <span key={line} className="block">
          <span className="relative inline-block"><span data-line>{line}{i < lines.length - 1 && ' '}</span><span data-block aria-hidden className="absolute inset-x-0 top-0 bottom-[0.08em] scale-x-0 bg-safelight" /></span>
        </span>
      ))}
    </Tag>
  )
}
