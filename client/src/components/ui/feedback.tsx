import { useEffect } from 'react'
import { create } from 'zustand'

const useToast = create<{ message: string; bad: boolean; show: (message: string, bad?: boolean) => void }>((set) => ({
  message: '', bad: false, show: (message, bad = false) => set({ message, bad }),
}))
export const toast = (message: string) => useToast.getState().show(message)
export const toastError = (error: unknown) => useToast.getState().show((error as Error).message, true)

export function Toaster() {
  const { message, bad, show } = useToast()
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => show(''), bad ? 7000 : 3000)
    return () => clearTimeout(timer)
  }, [message, bad, show])
  return (
    // Popover puts it in the top layer, above open drawers.
    <div role={bad ? 'alert' : 'status'} className="pointer-events-none fixed right-4 bottom-4 z-100 max-w-md">
      {message && <p ref={(el) => { if (el && !el.matches(':popover-open')) el.showPopover() }} {...{ popover: 'manual' }} className={`fixed inset-auto right-4 bottom-4 max-w-md border bg-ink p-4 text-paper ${bad ? 'border-bad' : 'border-muted'}`}>{message}</p>}
    </div>
  )
}

export const Loading = () => <p role="status" className="meta py-8 text-muted">Loading…</p>
export const Failed = ({ error, retry }: { error: unknown; retry?: () => void }) => <div role="alert" className="border border-bad/60 p-4"><p>{(error as Error).message}</p>{retry && <button type="button" onClick={retry} className="meta mt-2 h-10 underline">Try again</button>}</div>
