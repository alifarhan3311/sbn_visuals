import { useMutation } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { useCopy } from '@/hooks/useCopy'
import { SHORTCUTS, useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts'
import { useFinePointer, useReducedMotion } from '@/hooks/useMediaQuery'
import { useProjects, useServices, useSettings } from '@/hooks/useSite'
import { storage, track } from '@/lib/analytics'
import { api } from '@/lib/api'
import { useShortlist } from '@/lib/shortlist'
import { useExport } from './exportStore'

const Concierge = lazy(() => import('@/features/ai/Concierge'))

export function Shortcuts() {
  const [open, setOpen] = useState(false)
  const [hint, setHint] = useState(() => !storage.get('sbn:hint'))
  const [pastHero, setPastHero] = useState(false)
  // On a short window the hint would sit on top of the hero buttons, so it waits for the first scroll.
  useEffect(() => {
    if (!hint) return
    const onScroll = () => setPastHero(window.scrollY > window.innerHeight * 0.6)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [hint])
  const reduced = useReducedMotion()
  const finePointer = useFinePointer()
  useKeyboardShortcuts({ reduced, onHelp: () => setOpen(true) })
  const dismiss = () => { storage.set('sbn:hint', '1'); setHint(false) }
  return (
    <>
      {hint && pastHero && finePointer && (
        <div className="meta fixed bottom-[calc(var(--timeline-h)+16px)] left-6 z-40 flex items-center border border-line bg-panel pl-3">
          <button type="button" onClick={() => { setOpen(true); dismiss() }} className="h-10">J K L work here. Press ? for keys</button>
          <button type="button" aria-label="Dismiss hint" onClick={dismiss} className="size-10 text-muted hover:text-paper">✕</button>
        </div>
      )}
      {open && (
        <Dialog label="Keyboard shortcuts" onClose={() => setOpen(false)} className="w-[min(480px,94vw)] border border-line">
          <div className="flex items-center justify-between pl-6"><h2 className="font-bold">Keyboard shortcuts</h2><CloseButton onClose={() => setOpen(false)} /></div>
          <dl className="px-6 pb-6">{SHORTCUTS.map(([k, d]) => <div key={k} className="grid grid-cols-[5rem_1fr] items-center border-t border-line py-2"><dt><kbd className="meta border border-muted/60 px-2 py-1">{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
        </Dialog>
      )}
    </>
  )
}

export function FloatingActions() {
  const { data: settings } = useSettings()
  const { data: services } = useServices()
  const { data: projects } = useProjects()
  const { ids, toggle } = useShortlist()
  const service = useExport((s) => s.service)
  const [open, setOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const { copied, copy } = useCopy()
  const share = useMutation({ mutationFn: () => api.post<{ slug: string }>('/public/moodboard', { projectIds: ids }) })
  const name = services?.find((s) => s.slug === service)?.name.toLowerCase() ?? '[service]'
  const items = projects?.items.filter((p) => ids.includes(p._id)) ?? []
  const url = share.data ? `${location.origin}/moodboard/${share.data.slug}` : ''
  return (
    <div className="fixed right-3 bottom-[calc(var(--timeline-h)+12px)] z-40 flex gap-1 sm:right-6">
      {items.length > 0 && <Button variant="outline" className="bg-ink" onClick={() => { share.reset(); setOpen(true) }}>★ {items.length}<span className="sr-only"> in moodboard</span></Button>}
      {settings?.aiEnabled && <Button variant="outline" className="bg-ink" onClick={() => setAsking(true)}>Ask</Button>}
      {asking && <Suspense fallback={null}><Concierge onClose={() => setAsking(false)} /></Suspense>}
      {settings && (
        <a href={`https://wa.me/${settings.whatsapp}?text=${encodeURIComponent(`Salam, SBN Visuals — I need a ${name} shoot`)}`} target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click', { serviceSlug: service || undefined })}
          className="meta inline-flex h-10 items-center bg-paper px-4 text-[13px] font-semibold text-ink hover:bg-muted">WhatsApp</a>
      )}
      {open && (
        <Dialog label="Your moodboard" onClose={() => setOpen(false)} className="w-[min(560px,94vw)] border border-line">
          <div className="flex items-center justify-between pl-6"><h2 className="font-bold">Your moodboard</h2><CloseButton onClose={() => setOpen(false)} /></div>
          <ul className="px-6">{items.map((p) => (
            <li key={p._id} className="flex items-center gap-4 border-t border-line py-2">
              <img src={p.cover?.posterUrl ?? p.cover?.url} alt="" className="aspect-video w-24 object-cover" /><span className="flex-1">{p.title}</span>
              <button type="button" onClick={() => toggle(p._id)} className="meta h-10 text-muted hover:text-paper" aria-label={`Remove ${p.title}`}>REMOVE</button>
            </li>
          ))}</ul>
          <div className="border-t border-line p-6">
            {url
              ? <div className="flex gap-1"><input readOnly aria-label="Moodboard link" value={url} onFocus={(e) => e.target.select()} className="meta h-10 min-w-0 flex-1 border border-line bg-ink px-3" /><Button onClick={() => void copy(url)}>{copied ? 'Copied ✓' : 'Copy link'}</Button></div>
              : <Button variant="solid" disabled={!items.length || share.isPending} onClick={() => share.mutate()}>{share.isPending ? 'Making link…' : 'Share my moodboard'}</Button>}
            {share.isError && <p role="alert" className="mt-3 text-bad">{share.error.message}</p>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
