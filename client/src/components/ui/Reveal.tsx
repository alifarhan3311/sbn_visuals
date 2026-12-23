import { useRef } from 'react'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { gsap, useGSAP } from '@/lib/gsap'

/** Heading whose lines rise out of a mask one after another. */
export function Lines({ lines, as: Tag = 'h2', className = '' }: { lines: string[]; as?: 'h1' | 'h2' | 'h3'; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  const reduced = useReducedMotion()
  useGSAP(() => {
    if (reduced) return
    gsap.from(ref.current!.querySelectorAll('[data-line]'), {
      yPercent: 105, duration: 0.6, ease: 'power3.out', stagger: 0.04, scrollTrigger: { trigger: ref.current, start: 'top 90%', once: true },
    })
  }, { dependencies: [reduced, lines.join()], revertOnUpdate: true })
  return (
    <Tag ref={ref} className={`display ${className}`}>
      {lines.map((line, i) => (
        <span key={line} className="block overflow-hidden pt-[0.06em] pb-[0.14em]">
          <span data-line className="block">{line}{i < lines.length - 1 && ' '}</span>
        </span>
      ))}
    </Tag>
  )
}
