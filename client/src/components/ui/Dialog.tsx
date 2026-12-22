import { useEffect, useRef, type ReactNode } from 'react'
import { lockScroll } from '@/lib/lenis'

/**
 * Native modal dialog: the browser traps focus, handles Esc and returns focus on close.
 * Mount it to open, unmount it to close.
 */
export function Dialog({ label, onClose, className = '', children }: { label: string; onClose: () => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    const unlock = lockScroll()
    return () => {
      dialog.close()
      unlock()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={label}
      data-lenis-prevent
      onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      onPointerDown={(e) => { if (e.target === ref.current) onClose() }}
      className={`m-auto max-h-dvh max-w-none overflow-y-auto overscroll-contain bg-panel text-paper backdrop:bg-ink/85 ${className}`}
    >
      {children}
    </dialog>
  )
}

export const CloseButton = ({ onClose, className = '' }: { onClose: () => void; className?: string }) => (
  <button type="button" onClick={onClose} className={`meta h-10 px-3 text-muted hover:text-paper ${className}`}>
    CLOSE <kbd className="ml-1 hidden border border-line px-1 sm:inline">ESC</kbd>
  </button>
)
