import { useEffect, useRef, useState } from 'react'
import { useFrame } from '@/hooks/useFrame'

/** Vertical line with a triangle cap; becomes a bracket pair over anything marked data-cursor="bracket". */
export function PlayheadCursor() {
  const root = useRef<HTMLDivElement>(null)
  const pointer = useRef({ x: -100, y: -100, moved: false })
  const [mode, setMode] = useState<'hidden' | 'line' | 'bracket' | 'text'>('hidden')

  useEffect(() => {
    document.documentElement.classList.add('has-playhead-cursor')
    const move = (e: PointerEvent) => {
      pointer.current = { x: e.clientX, y: e.clientY, moved: true }
      const target = e.target instanceof Element ? e.target : null
      setMode(target?.closest('input, textarea, select') ? 'text' : target?.closest('[data-cursor="bracket"]') ? 'bracket' : 'line')
    }
    const leave = () => setMode('hidden')
    window.addEventListener('pointermove', move, { passive: true })
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      document.documentElement.classList.remove('has-playhead-cursor')
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  useFrame(() => {
    const p = pointer.current
    if (!p.moved || !root.current) return
    p.moved = false
    root.current.style.transform = `translate(${p.x}px, ${p.y}px)`
  })

  return (
    <div ref={root} aria-hidden data-mode={mode} className="group pointer-events-none fixed top-0 left-0 z-100 data-[mode=hidden]:hidden data-[mode=text]:hidden">
      <div className="mix-blend-difference group-data-[mode=bracket]:hidden">
        <div className="absolute top-0 left-0 h-6 w-px bg-paper" />
        <div className="absolute top-0 -left-[4px] h-[7px] w-[9px] bg-paper [clip-path:polygon(0_0,100%_0,50%_100%)]" />
      </div>
      <div className="absolute -top-3 -left-8 hidden w-16 justify-between font-mono text-2xl leading-6 text-paper group-data-[mode=bracket]:flex">
        <span>[</span><span>]</span>
      </div>
    </div>
  )
}
