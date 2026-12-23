import { useReducedMotion } from '@/hooks/useMediaQuery'
import { usePlayback } from '@/lib/playback'
import { Icon } from './icons'

/** Stops and starts everything on the page that moves by itself. */
export function PauseButton({ short = false }: { short?: boolean }) {
  const { paused, toggle } = usePlayback()
  if (useReducedMotion()) return null
  return (
    <button type="button" onClick={toggle} aria-label={paused ? 'Play moving pictures and videos' : 'Pause moving pictures and videos'} className="link flex min-h-11 min-w-11 items-center gap-2">
      <Icon name={paused ? 'play' : 'pause'} className="size-4" /><span className={short ? 'max-sm:hidden' : ''}>{paused ? 'Play' : 'Pause'}</span>
    </button>
  )
}
