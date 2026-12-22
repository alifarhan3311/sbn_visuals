import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import type { Lead } from '@/types/admin'
import { useAi } from './ai'
import { inputClass } from './Form'
import { Panel, toastError } from './ui'

/** Drafts a document for a lead. Nothing is stored or sent: the owner edits it here and takes the PDF. */
export function Documents({ lead }: { lead: Lead }) {
  const ai = useAi()
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const draft = useMutation({
    mutationFn: (kind: 'treatment' | 'shot-plan') => api.post<{ body: string }>(`/admin/leads/${lead._id}/document`, { kind }),
    onSuccess: (d, kind) => { setTitle(`${kind === 'treatment' ? 'Treatment' : 'Shot plan'}: ${lead.projectName || lead.name}`); setBody(d.body) },
    onError: toastError,
  })
  const pdf = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${api.base}/admin/documents/pdf`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title, body }) })
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.message ?? 'The PDF could not be made')
      const url = URL.createObjectURL(await res.blob())
      Object.assign(document.createElement('a'), { href: url, download: `${title.replace(/[^\w -]/g, '')}.pdf` }).click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    },
    onError: toastError,
  })
  if (!ai && !body) return null
  return (
    <Panel title="Treatment and shot plan" actions={<><Button variant="ghost" disabled={draft.isPending} onClick={() => draft.mutate('treatment')}>Draft treatment</Button><Button variant="ghost" disabled={draft.isPending} onClick={() => draft.mutate('shot-plan')}>Draft shot plan</Button></>}>
      {draft.isPending && <p role="status" className="text-muted">Writing…</p>}
      {body ? (
        <>
          <input aria-label="Document title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
          <textarea aria-label="Document text" rows={14} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} mt-2`} />
          <Button className="mt-2" disabled={!title.trim() || !body.trim() || pdf.isPending} onClick={() => pdf.mutate()}>{pdf.isPending ? 'Making PDF…' : 'Download PDF'}</Button>
          <p className="mt-2 text-sm leading-5 text-muted">Not saved here. Download it before you close this lead.</p>
        </>
      ) : !draft.isPending && <p className="text-muted">Drafts are written from this lead's notes and brief. Check every line before you share it.</p>}
    </Panel>
  )
}
