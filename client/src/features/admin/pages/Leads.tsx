import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button, ButtonLink, buttonClass } from '@/components/ui/Button'
import { api, query } from '@/lib/api'
import { dateTime, pkr, shortDate } from '@/lib/format'
import { BUDGET_OPTIONS } from '@/lib/options'
import type { Lead, LeadStatus, Page } from '@/types/admin'
import { useAi } from '../ai'
import { inputClass } from '../Form'
import { Documents } from '../Documents'
import { Drawer, Empty, Failed, Loading, PageHead, Panel, Status, toast, toastError } from '../ui'

const COLUMNS: [LeadStatus, string][] = [['new', 'New'], ['contacted', 'Contacted'], ['quoted', 'Quoted'], ['won', 'Won'], ['lost', 'Lost']]
const budget = (v: string) => BUDGET_OPTIONS.find(([k]) => k === v)?.[1] ?? v
const TEMPLATES: [string, string, (l: Lead) => string][] = [
  ['First reply', 'Your enquiry to SBN Visuals', (l) => `Salam ${l.name.split(' ')[0]},\n\nThanks for writing to us. I have read your notes and would like to ask a couple of questions before I quote.\n\nWhen is a good time for a short call?\n\nSadiq\nSBN Visuals`],
  ['Follow up', 'Following up on your project', (l) => `Salam ${l.name.split(' ')[0]},\n\nChecking in on your project. If the timing has changed, tell me what works and I will plan around it.\n\nSadiq\nSBN Visuals`],
]
const waNumber = (phone: string) => { const d = phone.replace(/\D/g, ''); return d.startsWith('0') ? `92${d.slice(1)}` : d }

export default function Leads() {
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [drag, setDrag] = useState<string | null>(null)
  const open = params.get('open')
  const { data, error, refetch } = useQuery({ queryKey: ['admin', 'leads', q], queryFn: () => api.get<Page<Lead>>(`/admin/leads${query({ q, limit: 200 })}`), placeholderData: (p) => p })
  const refresh = () => void client.invalidateQueries({ queryKey: ['admin', 'leads'] })
  const status = useMutation({ mutationFn: ({ id, status }: { id: string; status: LeadStatus }) => api.patch(`/admin/leads/${id}/status`, { status }), onSettled: refresh, onError: toastError })
  const show = (id: string | null) => setParams((p) => { if (id) p.set('open', id); else p.delete('open'); return p })
  const emails = new Map<string, number>()
  data?.items.forEach((l) => emails.set(l.email, (emails.get(l.email) ?? 0) + 1))
  return (
    <>
      <PageHead title="Leads">
        <input type="search" data-search aria-label="Search leads" placeholder="Search  /" value={q} onChange={(e) => setQ(e.target.value)} className={`${inputClass} w-48!`} />
        <ButtonLink href={`${api.base}/admin/leads/export.csv`}>Export CSV</ButtonLink>
      </PageHead>
      {error && <Failed error={error} retry={() => void refetch()} />}
      {!data && !error && <Loading />}
      {data && (
        <div className="grid auto-cols-[minmax(240px,1fr)] grid-flow-col gap-2 overflow-x-auto pb-4">
          {COLUMNS.map(([key, label]) => {
            const leads = data.items.filter((l) => l.status === key).sort((a, b) => b.score - a.score)
            return (
              <section key={key} aria-label={label} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag) status.mutate({ id: drag, status: key }); setDrag(null) }} className="min-h-[60dvh] border border-line bg-panel p-2">
                <h2 className="flex justify-between px-1 pb-2 font-semibold">{label}<span className="meta self-center text-muted">{leads.length}</span></h2>
                <ul className="grid gap-2">{leads.map((l) => (
                  <li key={l._id} draggable onDragStart={() => setDrag(l._id)} className="border border-line bg-ink p-3 hover:border-muted">
                    <button type="button" onClick={() => show(l._id)} className="block w-full text-left">
                      <span className="flex justify-between gap-2"><span className="font-semibold">{l.name}</span><span className={`meta ${l.score >= 65 ? 'text-scope' : 'text-muted'}`} title="Lead score">{l.score}</span></span>
                      <span className="block truncate text-sm leading-5 text-muted">{l.serviceSlug?.replace(/-/g, ' ') ?? 'No service picked'}</span>
                      <span className="meta mt-1 block text-muted">{budget(l.budgetRange)}</span>
                      <span className="meta mt-1 flex justify-between text-muted"><span>{shortDate(l.createdAt)}</span>{(emails.get(l.email) ?? 0) > 1 && <span className="text-warn">repeat</span>}</span>
                    </button>
                    <label className="sr-only" htmlFor={`st-${l._id}`}>Move {l.name}</label>
                    <select id={`st-${l._id}`} value={l.status} onChange={(e) => status.mutate({ id: l._id, status: e.target.value as LeadStatus })} className="meta mt-2 h-8 w-full border border-line bg-ink px-1 text-muted">{COLUMNS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
                  </li>
                ))}</ul>
              </section>
            )
          })}
        </div>
      )}
      {data?.items.length === 0 && <Empty>No leads yet. They appear here when someone sends the form on the site.</Empty>}
      {open && <LeadDrawer key={open} id={open} onClose={() => show(null)} refresh={refresh} />}
    </>
  )
}

function LeadDrawer({ id, onClose, refresh }: { id: string; onClose: () => void; refresh: () => void }) {
  const { data: lead, error, refetch } = useQuery({ queryKey: ['admin', 'lead', id], queryFn: () => api.get<Lead>(`/admin/leads/${id}`) })
  const { data: twins } = useQuery({ queryKey: ['admin', 'lead', id, 'twins'], queryFn: () => api.get<{ _id: string; name: string; status: string; createdAt: string }[]>(`/admin/leads/${id}/duplicates`) })
  const done = (message: string) => () => { toast(message); refresh(); void refetch() }
  if (error) return <Drawer title="Lead" onClose={onClose}><Failed error={error} /></Drawer>
  if (!lead) return <Drawer title="Lead" onClose={onClose}><Loading /></Drawer>
  const rows: [string, string | number | undefined | null][] = [['Email', lead.email], ['Phone', lead.phone], ['Company', lead.company], ['Project', lead.projectName], ['Service', lead.serviceSlug], ['Budget', budget(lead.budgetRange)], ['Shoot date', lead.shootDate && shortDate(lead.shootDate)], ['Locations', lead.locationCount], ['Source', [lead.source?.utmSource, lead.source?.utmCampaign, lead.source?.referrer].filter(Boolean).join(' / ') || 'Direct'], ['Received', dateTime(lead.createdAt)]]
  return (
    <Drawer wide title={lead.name} onClose={onClose}>
      <div className="grid gap-4">
        {twins && twins.length > 0 && <p className="border border-warn/60 p-3">Wrote before: {twins.map((t) => `${shortDate(t.createdAt)} (${t.status})`).join(', ')}</p>}
        <div className="flex flex-wrap gap-2">
          {lead.phone && <a className={buttonClass('solid')} target="_blank" rel="noreferrer" href={`https://wa.me/${waNumber(lead.phone)}?text=${encodeURIComponent(`Salam ${lead.name.split(' ')[0]}, this is SBN Visuals about your enquiry.`)}`}>WhatsApp</a>}
          {lead.convertedProjectId ? <Link className={buttonClass('outline')} to={`/admin/delivery/${lead.convertedProjectId}`}>Open project</Link> : <Convert lead={lead} done={done('Client and project created')} />}
        </div>
        <Panel><dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[6rem_1fr]"><dt className="text-muted">{k}</dt><dd className="break-words">{v}</dd></div>)}</dl>{lead.message && <p className="mt-4 border-t border-line pt-4 whitespace-pre-line">{lead.message}</p>}</Panel>
        {lead.brief && <Panel title="Brief"><dl className="grid gap-2">{([['Goal', lead.brief.objective], ['Audience', lead.brief.audience], ['Deliverables', lead.brief.deliverables.join(', ')], ['Formats', lead.brief.formats.join(', ')], ['Shots', lead.brief.shotTypes.join(', ')], ['References', lead.brief.references.join(', ')], ['Timeline', lead.brief.timeline]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid grid-cols-[7rem_1fr]"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}</dl></Panel>}
        <div className="grid gap-4 md:grid-cols-2">
          <Panel title={`Score ${lead.score} of 100`}><ul className="meta grid gap-1.5">{lead.scoreFactors.map((f) => <li key={f}>{f}</li>)}</ul></Panel>
          <Estimate lead={lead} done={done('Estimate saved')} />
        </div>
        {lead.recommendedAddOns.length > 0 && <Panel title="Add-ons">{lead.recommendedAddOns.map((a) => <p key={a.name} className="flex justify-between gap-4 py-1"><span>{a.name} <span className="text-muted">{a.reason}</span></span><span className="meta whitespace-nowrap">{pkr(a.pricePKR)}</span></p>)}</Panel>}
        <Documents lead={lead} />
        <Reply lead={lead} done={done('Sent')} />
        <Notes lead={lead} done={done('Note added')} />
      </div>
    </Drawer>
  )
}

function Estimate({ lead, done }: { lead: Lead; done: () => void }) {
  const [min, setMin] = useState(lead.estimate?.minPKR ?? 0)
  const [max, setMax] = useState(lead.estimate?.maxPKR ?? 0)
  const amount = Math.round((min + max) / 2)
  const check = useMutation({ mutationFn: () => api.get<{ verdict: string; message: string }>(`/admin/leads/${lead._id}/pricing-check?amount=${amount}`), onError: toastError })
  const approve = useMutation({ mutationFn: () => api.post(`/admin/leads/${lead._id}/estimate/approve`, { minPKR: min, maxPKR: max }), onSuccess: done, onError: toastError })
  return (
    <Panel title="Estimate" actions={<Status value={lead.estimate?.approvedByAdmin ? 'approved' : 'private'} />}>
      <p className="mb-3 text-sm leading-5 text-muted">{lead.estimate?.rationale ?? 'No estimate was made.'} {lead.estimate?.confidence && `Confidence: ${lead.estimate.confidence}.`}</p>
      <div className="flex gap-2"><input aria-label="From, PKR" type="number" min={0} value={min} onChange={(e) => setMin(Number(e.target.value))} className={inputClass} /><input aria-label="To, PKR" type="number" min={0} value={max} onChange={(e) => setMax(Number(e.target.value))} className={inputClass} /></div>
      <div className="mt-2 flex flex-wrap gap-2"><Button disabled={approve.isPending} onClick={() => approve.mutate()}>{lead.estimate?.approvedByAdmin ? 'Update' : 'Approve range'}</Button><Button variant="ghost" disabled={check.isPending || !amount} onClick={() => check.mutate()}>Compare with past deals</Button></div>
      {check.data && <p role="status" className={`mt-2 text-sm leading-5 ${check.data.verdict === 'low' ? 'text-warn' : ''}`}>{check.data.message}</p>}
    </Panel>
  )
}

function Reply({ lead, done }: { lead: Lead; done: () => void }) {
  const ai = useAi()
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const send = useMutation({ mutationFn: () => api.post<{ status: string }>(`/admin/leads/${lead._id}/email`, { subject, body }), onSuccess: (d) => { setBody(''); setSubject(''); done(); if (d.status === 'logged') toast('No mail provider is set up. The email was saved to the mail log, not sent') }, onError: toastError })
  const draft = useMutation({ mutationFn: () => api.post<{ subject: string; body: string }>(`/admin/leads/${lead._id}/reply-draft`), onSuccess: (d) => { setSubject(d.subject); setBody(d.body) }, onError: toastError })
  return (
    <Panel title="Reply by email" actions={<>{TEMPLATES.map(([name, s, make]) => <Button key={name} variant="ghost" onClick={() => { setSubject(s); setBody(make(lead)) }}>{name}</Button>)}{ai && <Button onClick={() => draft.mutate()} disabled={draft.isPending}>{draft.isPending ? 'Writing…' : 'AI draft'}</Button>}</>}>
      <input aria-label="Subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className={inputClass} />
      <textarea aria-label="Message" placeholder="Message" rows={8} value={body} onChange={(e) => setBody(e.target.value)} className={`${inputClass} mt-2`} />
      <Button variant="solid" className="mt-2" disabled={!subject || !body || send.isPending} onClick={() => send.mutate()}>{send.isPending ? 'Sending…' : `Send to ${lead.email}`}</Button>
    </Panel>
  )
}

function Notes({ lead, done }: { lead: Lead; done: () => void }) {
  const [body, setBody] = useState('')
  const add = useMutation({ mutationFn: () => api.post(`/admin/leads/${lead._id}/notes`, { body }), onSuccess: () => { setBody(''); done() }, onError: toastError })
  return (
    <Panel title="Private notes">
      {lead.notes.map((n) => <div key={n._id} className="border-b border-line py-2"><p className="whitespace-pre-line">{n.body}</p><p className="meta text-muted">{n.authorName} · {dateTime(n.createdAt)}</p></div>)}
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (body.trim()) add.mutate() }}><input aria-label="New note" value={body} onChange={(e) => setBody(e.target.value)} className={inputClass} /><Button type="submit" disabled={!body.trim() || add.isPending}>Add</Button></form>
    </Panel>
  )
}

function Convert({ lead, done }: { lead: Lead; done: () => void }) {
  const [open, setOpen] = useState(false)
  const [title, setTitle] = useState(lead.projectName || `${lead.company || lead.name} project`)
  const [invite, setInvite] = useState(true)
  const [book, setBook] = useState(Boolean(lead.shootDate))
  useEffect(() => { setBook(Boolean(lead.shootDate)) }, [lead.shootDate])
  const run = useMutation({ mutationFn: () => api.post(`/admin/leads/${lead._id}/convert`, { title, invite, bookShoot: book }), onSuccess: () => { setOpen(false); done() }, onError: toastError })
  if (!open) return <Button onClick={() => setOpen(true)}>Convert to client</Button>
  return (
    <form className="grid w-full gap-3 border border-muted/60 p-4" onSubmit={(e) => { e.preventDefault(); run.mutate() }}>
      <label className="meta" htmlFor="cv-title">Project title</label><input id="cv-title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      <label className="flex items-center gap-2"><input type="checkbox" checked={invite} onChange={(e) => setInvite(e.target.checked)} className="accent-scope" />Email {lead.email} a portal invite now</label>
      {lead.shootDate && <label className="flex items-center gap-2"><input type="checkbox" checked={book} onChange={(e) => setBook(e.target.checked)} className="accent-scope" />Hold {shortDate(lead.shootDate)} in the calendar</label>}
      <div className="flex gap-2"><Button type="submit" variant="solid" disabled={run.isPending || !title.trim()}>Create client and project</Button><Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  )
}
