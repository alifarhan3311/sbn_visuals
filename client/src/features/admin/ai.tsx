import { useMutation, useQuery } from '@tanstack/react-query'
import { Button, buttonClass } from '@/components/ui/Button'
import { api } from '@/lib/api'
import type { Booking } from '@/types/admin'
import { toast, toastError } from './ui'

/** True while AI is switched on, has a key and is inside its daily budget. Buttons hide otherwise. */
export function useAi(): boolean {
  const { data } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<{ aiState: { enabled: boolean; withinBudget: boolean } }>('/admin/settings') })
  return Boolean(data?.aiState.enabled && data.aiState.withinBudget)
}

const id = (v: any): string | undefined => (typeof v === 'object' ? v?._id : v) || undefined

/** Suggests text for a project. Fills the form only; nothing is saved until the owner presses Save. */
export function AiMetadata({ values, onApply }: { values: Record<string, any>; onApply: (v: Record<string, any>) => void }) {
  const ai = useAi()
  const run = useMutation({
    mutationFn: () => api.post<{ title: string; description: string; tags: string[]; alt: string; thumbnailSeconds: number | null }>(`/admin/media/${id(values.reel) ?? id(values.cover)}/ai-metadata`, { title: values.title, type: values.type }),
    onSuccess: (d) => { onApply({ title: values.title || d.title, summary: d.description, tags: d.tags }); toast(`Suggestions filled in. Check them, then save${d.thumbnailSeconds !== null ? `. Best thumbnail near ${d.thumbnailSeconds}s` : ''}`) },
    onError: toastError,
  })
  if (!ai || !(values.reel || values.cover)) return null
  return <Button variant="ghost" disabled={run.isPending} onClick={() => run.mutate()}>{run.isPending ? 'Watching…' : 'AI metadata'}</Button>
}

/** The server falls back to a filled-in template when AI is off, so this is always available. */
export function CallSheet({ row, onApply }: { row: Booking; onApply: (body: string) => void }) {
  const run = useMutation({ mutationFn: () => api.post<{ body: string }>(`/admin/bookings/${row._id}/call-sheet`), onSuccess: (d) => { onApply(d.body); toast('Call sheet drafted. Edit it, then save') }, onError: toastError })
  return <><Button onClick={() => run.mutate()} disabled={run.isPending}>{run.isPending ? 'Writing…' : 'Draft call sheet'}</Button>{row.callSheet?.body && <a href={`${api.base}/admin/bookings/${row._id}/call-sheet.pdf`} target="_blank" rel="noreferrer" className={buttonClass('ghost')}>PDF</a>}</>
}
