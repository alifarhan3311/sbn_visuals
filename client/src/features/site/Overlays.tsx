import { useMutation } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/icons'
import { useCopy } from '@/hooks/useCopy'
import { useProjects, useServices, useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { api } from '@/lib/api'
import { useShortlist } from '@/lib/shortlist'
import { useExport } from './exportStore'
import { whatsappLink } from './Nav'

const Concierge = lazy(() => import('@/features/ai/Concierge'))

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
  const name = services?.find((s) => s.slug === service)?.name.toLowerCase()
  const items = projects?.items.filter((p) => ids.includes(p._id)) ?? []
  const url = share.data ? `${location.origin}/moodboard/${share.data.slug}` : ''
  return (
    <div className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-40 flex gap-2 sm:right-5">
      {items.length > 0 && <Button className="bg-safelight" onClick={() => { share.reset(); setOpen(true) }}><Icon name="heart" />{items.length} saved</Button>}
      {settings?.aiEnabled && <Button variant="solid" onClick={() => setAsking(true)}>Ask</Button>}
      {asking && <Suspense fallback={null}><Concierge onClose={() => setAsking(false)} /></Suspense>}
      {settings && (
        <a href={whatsappLink(settings.whatsapp, name)} target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click', { serviceSlug: service || undefined })}
          className={buttonClass('solid', 'max-md:!px-3.5')}><Icon name="chat" /><span className="max-md:sr-only">WhatsApp</span></a>
      )}
      {open && (
        <Dialog label="Your moodboard" onClose={() => setOpen(false)} className="w-[min(560px,94vw)]">
          <div className="flex items-center justify-between pl-6"><h2 className="display text-2xl">Your moodboard</h2><CloseButton onClose={() => setOpen(false)} /></div>
          <ul className="px-6">{items.map((p) => (
            <li key={p._id} className="flex items-center gap-4 border-t border-line py-2">
              <img src={p.cover?.posterUrl ?? p.cover?.url} alt="" className="aspect-video w-24 object-cover" /><span className="flex-1">{p.title}</span>
              <button type="button" onClick={() => toggle(p._id)} className="meta h-10 text-muted hover:text-paper" aria-label={`Remove ${p.title}`}>Remove</button>
            </li>
          ))}</ul>
          <div className="border-t border-line p-6">
            {url
              ? <div className="flex gap-1"><input readOnly aria-label="Moodboard link" value={url} onFocus={(e) => e.target.select()} className="meta h-10 min-w-0 flex-1 border border-line bg-ink px-3" /><Button onClick={() => void copy(url)}>{copied ? 'Copied' : 'Copy link'}</Button></div>
              : <Button variant="solid" disabled={!items.length || share.isPending} onClick={() => share.mutate()}>{share.isPending ? 'Making link…' : 'Share my moodboard'}</Button>}
            {share.isError && <p role="alert" className="mt-3 text-bad">{share.error.message}</p>}
          </div>
        </Dialog>
      )}
    </div>
  )
}
