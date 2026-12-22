import { useRef, type ReactNode } from 'react'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { gsap, useGSAP } from '@/lib/gsap'

/** Entrance: a hard-edged wipe, the way an edit cuts. No fades. */
export function Wipe({ children, className, from = 'left' }: { children: ReactNode; className?: string; from?: 'left' | 'bottom' }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useGSAP(() => {
    if (reduced) return
    gsap.fromTo(ref.current, { clipPath: from === 'left' ? 'inset(0 100% 0 0)' : 'inset(100% 0 0 0)' }, {
      clipPath: 'inset(0 0% 0 0)', duration: 0.6, ease: 'power3.out', clearProps: 'clipPath',
      scrollTrigger: { trigger: ref.current!.parentElement, start: 'top 85%', once: true },
    })
  }, { dependencies: [reduced], revertOnUpdate: true })
  return <div ref={ref} className={className}>{children}</div>
}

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
        <span key={line} className="block overflow-hidden pt-[0.06em]">
          <span data-line className="block">{line}{i < lines.length - 1 && ' '}</span>
        </span>
      ))}
    </Tag>
  )
}
