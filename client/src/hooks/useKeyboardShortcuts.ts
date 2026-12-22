import { useEffect, useRef } from 'react'
import { useFrame } from './useFrame'
import { scrollToY } from '@/lib/lenis'
import { clipAt, goToClip, readProgress, SEQUENCE_SECONDS, useSequence } from '@/lib/sequence'

export const SHORTCUTS = [
  ['J', 'Scrub back. Press again to go faster'], ['K', 'Stop'], ['L', 'Scrub forward. Press again to go faster'], ['Space', 'Play or pause the page'],
  ['M', 'Drop a marker on the timeline'], ['F', 'Fullscreen the clip under the cursor'], ['?', 'Show these shortcuts'], ['Esc', 'Close'],
] as const

/** Editor transport for the page: J K L shuttle, Space plays, M marks. */
export function useKeyboardShortcuts({ reduced, onHelp }: { reduced: boolean; onHelp: () => void }) {
  const speed = useRef(0)
  const y = useRef(0)
  const hovered = useRef<Element | null>(null)
  const help = useRef(onHelp)
  help.current = onHelp

  useFrame((_t, delta) => {
    if (!speed.current) return
    const { maxScroll } = useSequence.getState()
    y.current = Math.min(maxScroll, Math.max(0, y.current + (speed.current * delta * maxScroll) / 1000 / (SEQUENCE_SECONDS / 2)))
    scrollToY(y.current, { immediate: true })
    if (y.current <= 0 || y.current >= maxScroll) speed.current = 0
  }, !reduced)

  useEffect(() => {
    const shuttle = (direction: 1 | -1) => {
      if (reduced) {
        // No continuous movement: J and L step between clips instead.
        const { clips } = useSequence.getState()
        const i = clips.findIndex((c) => c.id === clipAt(readProgress())?.id)
        const next = clips[i + direction]
        return next && goToClip(next.id)
      }
      y.current = window.scrollY
      speed.current = Math.sign(speed.current) === direction ? Math.max(-8, Math.min(8, speed.current * 2)) : direction
    }
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return
      if (target.closest('input, textarea, select, [contenteditable]')) return
      switch (e.key.toLowerCase()) {
        case 'j': return shuttle(-1)
        case 'l': return shuttle(1)
        case 'k': speed.current = 0; return
        case ' ':
          // Space keeps its normal job on buttons and links, and pages down when motion is reduced.
          if (reduced || target.closest('button, a, summary, video')) return
          e.preventDefault()
          y.current = window.scrollY
          speed.current = speed.current ? 0 : 1
          return
        case 'm': {
          const { markers, setMarkers } = useSequence.getState()
          const at = readProgress()
          return setMarkers(markers.some((m) => Math.abs(m - at) < 0.004) ? markers.filter((m) => Math.abs(m - at) >= 0.004) : [...markers, at])
        }
        case 'f': {
          if (document.fullscreenElement) return void document.exitFullscreen()
          const el = hovered.current?.closest('article, li, #hero, a')?.querySelector('video, img') ?? null
          return void el?.requestFullscreen?.().catch(() => {})
        }
        case '?': return help.current()
      }
    }
    const stop = () => { speed.current = 0 }
    const over = (e: PointerEvent) => { hovered.current = e.target as Element }
    window.addEventListener('keydown', key)
    window.addEventListener('wheel', stop, { passive: true })
    window.addEventListener('touchstart', stop, { passive: true })
    window.addEventListener('pointerover', over, { passive: true })
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('wheel', stop)
      window.removeEventListener('touchstart', stop)
      window.removeEventListener('pointerover', over)
    }
  }, [reduced])
}
