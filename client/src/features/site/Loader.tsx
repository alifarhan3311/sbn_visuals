import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '@/hooks/useMediaQuery'
import { storage } from '@/lib/analytics'
import { gsap } from '@/lib/gsap'

const FILES = Array.from({ length: 24 }, (_, i) => `SBN_A${String(1 + (i >> 3)).padStart(3, '0')}_C${String(1 + ((i * 7) % 40)).padStart(3, '0')}.MOV`)

/** Media ingest screen. First visit of a session only, never with reduced motion, and any key or click skips it. */
export function Loader() {
  const reduced = useReducedMotion()
  const [stage, setStage] = useState<'run' | 'flash' | 'done'>(() => (reduced || location.pathname !== '/' || storage.get('sbn:ingested', 'session') ? 'done' : 'run'))
  const percent = useRef<HTMLSpanElement>(null)
  const list = useRef<HTMLOListElement>(null)

  useEffect(() => {
    if (stage !== 'run') return
    const finish = () => { storage.set('sbn:ingested', '1', 'session'); setStage('flash') }
    const p = { v: 0 }
    const tween = gsap.to(p, {
      v: 100, duration: 1.1, ease: 'steps(24)', onComplete: finish,
      onUpdate: () => {
        if (percent.current) percent.current.textContent = `${Math.round(p.v)}%`
        if (list.current) list.current.style.transform = `translateY(-${p.v * 0.7}%)`
      },
    })
    window.addEventListener('keydown', finish)
    window.addEventListener('pointerdown', finish)
    return () => { tween.kill(); window.removeEventListener('keydown', finish); window.removeEventListener('pointerdown', finish) }
  }, [stage])
  useEffect(() => {
    if (stage !== 'flash') return
    const timer = setTimeout(() => setStage('done'), 42)
    return () => clearTimeout(timer)
  }, [stage])

  if (stage === 'done' || reduced) return null
  if (stage === 'flash') return createPortal(<div aria-hidden className="fixed inset-0 z-100 bg-paper" />, document.body)
  return createPortal(
    <div role="status" aria-label="Loading" className="fixed inset-0 z-100 flex flex-col justify-end bg-ink p-6 sm:p-12">
      <div aria-hidden className="meta absolute top-6 right-6 h-1/2 overflow-hidden text-right text-muted sm:top-12 sm:right-12"><ol ref={list}>{FILES.map((f, i) => <li key={i} className="py-1">{f}</li>)}</ol></div>
      <p aria-hidden className="font-mono text-xl sm:text-3xl">INGESTING MEDIA… <span ref={percent}>0%</span></p>
    </div>,
    document.body,
  )
}
