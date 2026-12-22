import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { useAi } from '../ai'
import { inputClass } from '../Form'
import { useAdmin } from '../session'
import { Empty, Failed, Loading, PageHead, Panel, toast, toastError } from '../ui'

interface Draft { _id: string; subject: string; body: string; reason?: string; clientId: { _id: string; name: string; company?: string; email: string; phone?: string; whatsapp?: string } | null }
interface Digest { rows: [string, string][]; focus: string[] }

/** Messages to clients who have gone quiet. Written for the owner, sent only when someone presses send. */
export default function FollowUps() {
  const client = useQueryClient()
  const ai = useAi()
  const me = useAdmin()
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'outreach'], queryFn: () => api.get<Draft[]>('/admin/outreach') })
  const digest = useQuery({ queryKey: ['admin', 'digest'], queryFn: () => api.get<Digest>('/admin/digest'), staleTime: 300_000 })
  const refresh = () => void client.invalidateQueries({ queryKey: ['admin', 'outreach'] })
  const find = useMutation({ mutationFn: () => api.post<{ made: number }>('/admin/outreach/refresh'), onSuccess: (d) => { toast(d.made ? `${d.made} new draft${d.made === 1 ? '' : 's'}` : 'No quiet clients to write to right now'); refresh() }, onError: toastError })
  const mail = useMutation({ mutationFn: () => api.post('/admin/digest'), onSuccess: () => toast('Digest sent to the owner address'), onError: toastError })
  return (
    <>
      <PageHead title="Follow-ups"><Button disabled={!ai || find.isPending} title={ai ? undefined : 'Needs AI switched on'} onClick={() => find.mutate()}>{find.isPending ? 'Looking…' : 'Find quiet clients'}</Button></PageHead>
      <div className="grid items-start gap-4 lg:grid-cols-[1.5fr_1fr]">
        <div className="grid gap-4">
          {error && <Failed error={error} retry={() => void refetch()} />}
          {!data && !error && <Loading />}
          {data?.length === 0 && <Empty>No drafts waiting. Clients with no project for a while appear here.</Empty>}
          {data?.filter((d) => d.clientId).map((d) => <DraftCard key={d._id} draft={d} refresh={refresh} />)}
        </div>
        <Panel title="This week" actions={me.role === 'owner' && <Button variant="ghost" disabled={mail.isPending} onClick={() => mail.mutate()}>Email it to me</Button>}>
          {digest.isPending && <Loading />}
          {digest.error && <Failed error={digest.error} />}
          {digest.data && <><dl>{digest.data.rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-b border-line py-2"><dt className="text-muted">{k}</dt><dd className="text-right">{v}</dd></div>)}</dl>{digest.data.focus.length > 0 && <><h3 className="mt-4 font-semibold">Suggested focus</h3><ul className="mt-1 list-disc pl-5">{digest.data.focus.map((f) => <li key={f}>{f}</li>)}</ul></>}</>}
        </Panel>
      </div>
    </>
  )
}

function DraftCard({ draft, refresh }: { draft: Draft; refresh: () => void }) {
  const person = draft.clientId!
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const digits = (person.whatsapp || person.phone || '').replace(/\D/g, '')
  const phone = digits.startsWith('0') ? `92${digits.slice(1)}` : digits
  const send = useMutation({
    mutationFn: async (via: 'email' | 'whatsapp') => { await api.patch(`/admin/outreach/${draft._id}`, { subject, body }); return api.post<{ status: string }>(`/admin/outreach/${draft._id}/send`, { via }) },
    onSuccess: (d, via) => { toast(via === 'whatsapp' ? 'Marked as sent' : d.status === 'logged' ? 'No mail provider is set up. The email was saved to the mail log, not sent' : 'Sent'); refresh() }, onError: toastError,
  })
  const drop = useMutation({ mutationFn: () => api.patch(`/admin/outreach/${draft._id}`, { status: 'dismissed' }), onSuccess: refresh, onError: toastError })
  const busy = send.isPending || drop.isPending || !subject.trim() || !body.trim()
  return (
    <Panel title={person.company ? `${person.name}, ${person.company}` : person.name} actions={<Button variant="ghost" disabled={drop.isPending} onClick={() => drop.mutate()}>Dismiss</Button>}>
      {draft.reason && <p className="mb-3 text-sm leading-5 text-muted">{draft.reason}</p>}
      <input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
      <textarea aria-label="Message" rows={7} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} mt-2`} />
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="solid" disabled={busy} onClick={() => send.mutate('email')}>Email {person.email}</Button>
        {phone && <Button disabled={busy} onClick={() => { window.open(`https://wa.me/${phone}?text=${encodeURIComponent(body)}`, '_blank', 'noopener'); send.mutate('whatsapp') }}>Open in WhatsApp</Button>}
      </div>
    </Panel>
  )
}
