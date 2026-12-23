import { useMutation } from '@tanstack/react-query'
import { inputClass } from '@/components/forms/Field'
import { Link } from 'react-router'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { useCopy } from '@/hooks/useCopy'
import { api } from '@/lib/api'
import { dateTime, pkr, shortDate } from '@/lib/format'
import { TYPE_LABEL } from '@/lib/labels'
import type { AdminPackage, AdminProject, Booking, Client, ClientProject, Invoice } from '@/types/admin'
import { AiMetadata, CallSheet } from './ai'
import { preview } from './MediaPicker'
import type { Resource } from './ResourcePage'
import { useAdmin } from './session'
import { Status, toast, toastError } from './ui'

const active = { label: 'Shown on site', render: (r: { isActive: boolean }) => <Status value={r.isActive ? 'published' : 'hidden'} /> }
const activeField = { key: 'isActive', label: 'Show on site', type: 'toggle' } as const
const TYPES = Object.entries(TYPE_LABEL) as [string, string][]

function ProjectActions({ row, refresh, close }: { row: AdminProject; refresh: () => void; close: () => void }) {
  const publish = useMutation({ mutationFn: (status: string) => api.post(`/admin/projects/${row._id}/publish`, { status }), onSuccess: (_d, status) => { toast(status === 'published' ? 'Published' : 'Moved to draft'); refresh(); close() }, onError: toastError })
  const duplicate = useMutation({ mutationFn: () => api.post(`/admin/projects/${row._id}/duplicate`), onSuccess: () => { toast('Copy made as a draft'); refresh(); close() }, onError: toastError })
  return (
    <>
      <Button onClick={() => publish.mutate(row.status === 'published' ? 'draft' : 'published')}>{row.status === 'published' ? 'Unpublish' : 'Publish'}</Button>
      <Button variant="ghost" onClick={() => duplicate.mutate()}>Duplicate</Button>
    </>
  )
}

export const projects: Resource = {
  path: 'projects', title: 'Projects', singular: 'project', reorder: true, wide: true, name: (p: AdminProject) => p.title,
  filters: [{ key: 'status', label: 'Status', options: [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']] }, { key: 'type', label: 'Type', options: TYPES }, { key: 'aspectRatios', label: 'Ratio', options: [['16:9', '16:9'], ['9:16', '9:16'], ['1:1', '1:1']] }, { key: 'featured', label: 'Featured', options: [['true', 'Yes'], ['false', 'No']] }],
  columns: [
    { label: 'Title', render: (p: AdminProject) => <span className="flex items-center gap-3">{preview(p.cover) ? <img src={preview(p.cover)} alt="" className="aspect-video w-16 object-cover" /> : <span className="hatch aspect-video w-16" />}<span>{p.title}{p.isPlaceholder && <span className="meta block font-normal text-warn">demo entry</span>}</span></span> },
    { label: 'Client', render: (p) => p.clientName ?? '—' }, { label: 'Type', render: (p: AdminProject) => TYPE_LABEL[p.type] }, { label: 'Year', render: (p) => <span className="meta">{p.year ?? '—'}</span> },
    { label: 'Opens', render: (p: AdminProject) => <span className="meta">{p.stats?.opens ?? 0}</span> }, { label: 'Status', render: (p) => <Status value={p.status} /> },
  ],
  empty: { title: '', type: 'wedding', role: [], credits: [], tags: [], stills: [], aspectRatios: ['16:9'], status: 'draft', year: new Date().getFullYear() },
  fields: [
    { key: 'title', label: 'Title', type: 'text' }, { key: 'slug', label: 'Address', hint: 'blank = from title', type: 'slug' }, { key: 'clientName', label: 'Client name', type: 'text' }, { key: 'type', label: 'Type', type: 'select', options: TYPES },
    { key: 'summary', label: 'Summary', type: 'textarea', rows: 2 }, { key: 'brief', label: 'Brief', type: 'textarea' }, { key: 'reel', label: 'Video', type: 'media', kind: 'video', full: true }, { key: 'cover', label: 'Cover', type: 'media', full: true }, { key: 'stills', label: 'Stills', type: 'mediaList' },
    { key: 'grade.before', label: 'Grade: before', type: 'media', kind: 'image', full: true }, { key: 'grade.after', label: 'Grade: after', type: 'media', kind: 'image', full: true },
    { key: 'year', label: 'Year', type: 'number', min: 1990, max: 2100 }, { key: 'durationSeconds', label: 'Length in seconds', type: 'number', min: 0 }, { key: 'aspectRatios', label: 'Frame ratios', type: 'multi', options: [['16:9', '16:9'], ['9:16', '9:16'], ['1:1', '1:1']] },
    { key: 'tags', label: 'Tags', hint: 'comma between', type: 'tags' }, { key: 'role', label: 'Our role', hint: 'comma between', type: 'tags' },
    { key: 'credits', label: 'Credits', type: 'repeat', add: 'Add credit', empty: { name: '', role: '' }, fields: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'role', label: 'Role', type: 'text' }] },
    { key: 'seo.title', label: 'Search title', type: 'text' }, { key: 'seo.description', label: 'Search description', type: 'text' }, { key: 'seo.ogImage', label: 'Share image', type: 'media', kind: 'image', full: true },
    { key: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['published', 'Published'], ['archived', 'Archived']] }, { key: 'featured', label: 'Featured', type: 'toggle' }, { key: 'isPlaceholder', label: 'Demo entry', hint: 'Labelled as a demo on the site', type: 'toggle' },
  ],
  actions: (row, h) => <><ProjectActions row={row} refresh={h.refresh} close={h.close} /><AiMetadata values={h.values} onApply={h.patchValues} /></>,
}

const slugOptions = { key: 'serviceSlugs', label: 'Suggest for services', hint: 'addresses, comma between', type: 'tags' } as const
export const services: Resource = {
  path: 'services', title: 'Services', singular: 'service', reorder: true, name: (s) => s.name, empty: { name: '', slug: '', deliverables: [], margin: 'normal', isActive: true },
  columns: [{ label: 'Name', render: (s) => s.name }, { label: 'Turnaround', render: (s) => s.turnaround ?? '—' }, { label: 'Margin', render: (s) => <span className="meta">{s.margin}</span> }, active],
  fields: [
    { key: 'name', label: 'Name', type: 'text' }, { key: 'slug', label: 'Address', hint: 'e.g. brand-films', type: 'slug' }, { key: 'blurb', label: 'One line', type: 'textarea', rows: 2 }, { key: 'deliverables', label: 'What they get', hint: 'one per line', type: 'lines' }, { key: 'turnaround', label: 'Turnaround', type: 'text' },
    { key: 'margin', label: 'Margin', hint: 'for lead score only', type: 'select', options: [['low', 'Low'], ['normal', 'Normal'], ['high', 'High']] },
    activeField,
  ],
}
export const packages: Resource = {
  path: 'packages', title: 'Packages', singular: 'package', reorder: true, name: (p) => p.name, empty: { name: '', tier: 1, startingPricePKR: 0, includes: [], excludes: [], revisionsIncluded: 2, deliveryDays: 14, locationsIncluded: 1, addOns: [], isPlaceholderPricing: false, isActive: true },
  columns: [{ label: 'Name', render: (p) => p.name }, { label: 'Tier', render: (p) => <span className="meta">{p.tier}</span> }, { label: 'Starting from', render: (p: AdminPackage) => <span className="meta">{pkr(p.startingPricePKR)}{p.isPlaceholderPricing && <span className="ml-2 text-warn">indicative</span>}</span> }, active],
  fields: [
    { key: 'name', label: 'Name', type: 'text' }, { key: 'tier', label: 'Tier', type: 'select', numeric: true, options: [[1, '1, smallest'], [2, '2'], [3, '3, largest']] }, { key: 'startingPricePKR', label: 'Starting price, PKR', type: 'number', min: 0 },
    { key: 'isPlaceholderPricing', label: 'Price is only indicative', hint: 'Shows an INDICATIVE badge', type: 'toggle' }, { key: 'includes', label: 'Includes', hint: 'one per line', type: 'lines' }, { key: 'excludes', label: 'Does not include', hint: 'one per line', type: 'lines' },
    { key: 'revisionsIncluded', label: 'Revision rounds', type: 'number', min: 0 }, { key: 'deliveryDays', label: 'Delivery days', type: 'number', min: 1 }, { key: 'locationsIncluded', label: 'Locations included', type: 'number', min: 1 }, activeField,
    { key: 'addOns', label: 'Add-ons', type: 'repeat', add: 'Add add-on', empty: { name: '', pricePKR: 0, description: '', serviceSlugs: [] }, fields: [{ key: 'name', label: 'Name', type: 'text' }, { key: 'pricePKR', label: 'Price, PKR', type: 'number', min: 0 }, { key: 'description', label: 'Why it helps', type: 'text' }, slugOptions] },
  ],
}
const GEAR = [['camera', 'Camera'], ['lens', 'Lens'], ['light', 'Light'], ['audio', 'Audio'], ['grade', 'Grade'], ['other', 'Other']] as const
export const gear: Resource = {
  path: 'gear', title: 'Gear', singular: 'item', reorder: true, name: (g) => g.name, empty: { category: 'camera', name: '', note: '', isActive: true }, filters: [{ key: 'category', label: 'Category', options: GEAR }],
  columns: [{ label: 'Name', render: (g) => g.name }, { label: 'Category', render: (g) => <span className="meta">{g.category}</span> }, { label: 'Note', render: (g) => g.note ?? '' }, active],
  fields: [{ key: 'category', label: 'Category', type: 'select', options: GEAR }, { key: 'name', label: 'Name', type: 'text' }, { key: 'note', label: 'Note', type: 'text', full: true }, activeField],
}
export const faqs: Resource = {
  path: 'faqs', title: 'FAQs', singular: 'question', reorder: true, name: (f) => f.question, empty: { question: '', answer: '', isActive: true },
  columns: [{ label: 'Question', render: (f) => f.question }, active], fields: [{ key: 'question', label: 'Question', type: 'text', full: true }, { key: 'answer', label: 'Answer', type: 'textarea', rows: 6 }, activeField],
}
export const testimonials: Resource = {
  path: 'testimonials', title: 'Testimonials', singular: 'testimonial', reorder: true, name: (t) => t.clientName, empty: { clientName: '', company: '', body: '', isApproved: false }, filters: [{ key: 'isApproved', label: 'Approved', options: [['true', 'Yes'], ['false', 'No']] }],
  columns: [{ label: 'Client', render: (t) => t.clientName }, { label: 'Quote', render: (t) => <span className="line-clamp-1">{t.body}</span> }, { label: 'Status', render: (t) => <Status value={t.isApproved ? 'published' : 'waiting for approval'} /> }],
  fields: [{ key: 'clientName', label: 'Client name', type: 'text' }, { key: 'company', label: 'Company', type: 'text' }, { key: 'body', label: 'Quote', hint: 'their exact words', type: 'textarea' }, { key: 'rating', label: 'Rating 1-5', type: 'number', min: 1, max: 5 }, { key: 'isApproved', label: 'Approved, show on site', type: 'toggle' }],
}
export const logos: Resource = {
  path: 'client-logos', title: 'Client logos', singular: 'logo', reorder: true, name: (l) => l.name, empty: { name: '', isActive: true },
  columns: [{ label: 'Name', render: (l) => l.name }, { label: 'Logo', render: (l) => (preview(l.logo) ? <img src={preview(l.logo)} alt="" className="h-8" /> : '—') }, active],
  fields: [{ key: 'name', label: 'Client', type: 'text' }, { key: 'url', label: 'Website', type: 'text' }, { key: 'logo', label: 'Logo', type: 'media', kind: 'image' }, activeField],
}

/** For sending by WhatsApp or SMS, which works with no mail provider set up. */
function SignInLink({ client, url, onClose }: { client: Client; url: string; onClose: () => void }) {
  const { copied, copy } = useCopy()
  const digits = (client.whatsapp || client.phone || '').replace(/\D/g, '').replace(/^0(?=3)/, '92')
  const text = `Salam ${client.name}, this is your SBN Visuals project room. The link works once: ${url}`
  return (
    <Dialog label="Sign-in link" onClose={onClose} className="w-[min(520px,94vw)]">
      <div className="flex items-center justify-between pl-6"><h2 className="font-bold">Sign-in link for {client.name}</h2><CloseButton onClose={onClose} /></div>
      <div className="grid gap-4 p-6 pt-2">
        <p>It opens {client.name}’s project room without a password. It works once, for 7 days, so send it only to them.</p>
        <input readOnly aria-label="Sign-in link" value={url} onFocus={(e) => e.target.select()} className={inputClass} />
        <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={() => void copy(url)}>{copied ? 'Copied' : 'Copy link'}</Button><a href={`https://wa.me/${digits}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className={buttonClass('outline')}>Send on WhatsApp</a></div>
      </div>
    </Dialog>
  )
}

function ClientActions({ row }: { row: Client }) {
  const invite = useMutation({ mutationFn: () => api.post<{ status: string }>(`/admin/clients/${row._id}/invite`), onSuccess: (d) => toast(d.status === 'sent' ? 'Invite sent' : 'Invite saved to the mail log. No mail provider is set up'), onError: toastError })
  const signOut = useMutation({ mutationFn: () => api.post(`/admin/clients/${row._id}/sign-out`), onSuccess: () => toast('Signed out on every device'), onError: toastError })
  const link = useMutation({ mutationFn: () => api.post<{ url: string }>(`/admin/clients/${row._id}/link`), onError: toastError })
  const owner = useAdmin().role === 'owner'
  return <>{owner && <Button onClick={() => link.mutate()} disabled={link.isPending}>Get sign-in link</Button>}{link.data && <SignInLink client={row} url={link.data.url} onClose={() => link.reset()} />}<Button onClick={() => invite.mutate()} disabled={invite.isPending}>{row.lastSeenAt ? 'Email invite again' : 'Email invite'}</Button><Button variant="ghost" onClick={() => signOut.mutate()}>Sign out</Button></>
}
export const clients: Resource = {
  path: 'clients', title: 'Clients', singular: 'client', name: (c) => c.name, empty: { name: '', email: '', tags: [], portalEnabled: false, source: 'manual' },
  columns: [{ label: 'Name', render: (c: Client) => c.name }, { label: 'Company', render: (c) => c.company ?? '—' }, { label: 'Email', render: (c) => c.email }, { label: 'Billed', render: (c) => <span className="meta">{pkr(c.totalBilled)}</span> }, { label: 'Portal', render: (c) => <span className="meta">{c.portalEnabled ? (c.lastSeenAt ? `seen ${dateTime(c.lastSeenAt)}` : 'invited') : 'off'}</span> }],
  fields: [
    { key: 'name', label: 'Name', type: 'text' }, { key: 'company', label: 'Company', type: 'text' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'phone', label: 'Phone', type: 'text' }, { key: 'whatsapp', label: 'WhatsApp', hint: '923001234567', type: 'text' },
    { key: 'source', label: 'Came from', type: 'select', options: [['lead', 'Website lead'], ['referral', 'Referral'], ['manual', 'Added by hand']] }, { key: 'tags', label: 'Tags', hint: 'comma between', type: 'tags' }, { key: 'portalEnabled', label: 'Can use the client portal', type: 'toggle' }, { key: 'notes', label: 'Private notes', hint: 'never shown to the client', type: 'textarea' },
  ],
  actions: (row) => <ClientActions row={row} />,
}
export const clientRef = { type: 'ref', path: 'clients', title: (c: Client) => (c.company ? `${c.name}, ${c.company}` : c.name) } as const
export const projectRef = { type: 'ref', path: 'client-projects', title: (p: ClientProject) => p.title } as const

export const bookings: Resource = {
  path: 'bookings', title: 'Bookings', singular: 'booking', name: (b: Booking) => b.title, empty: { title: '', allDay: true, start: '', end: '', crew: [], gear: [], status: 'tentative' }, columns: [],
  fields: [
    { key: 'title', label: 'Title', type: 'text', full: true }, { key: 'start', label: 'First day', type: 'date' }, { key: 'end', label: 'Last day', type: 'date' }, { key: 'status', label: 'Status', hint: 'confirmed blocks the site', type: 'select', options: [['tentative', 'Tentative'], ['confirmed', 'Confirmed'], ['completed', 'Completed'], ['cancelled', 'Cancelled']] }, { key: 'location', label: 'Location', type: 'text' },
    { key: 'clientId', label: 'Client', ...clientRef }, { key: 'clientProjectId', label: 'Project', ...projectRef }, { key: 'crew', label: 'Crew', hint: 'comma between', type: 'tags' }, { key: 'gear', label: 'Gear', hint: 'comma between', type: 'tags' }, { key: 'notes', label: 'Notes', type: 'textarea' }, { key: 'callSheet.body', label: 'Call sheet', hint: 'clients see it once confirmed', type: 'textarea', rows: 12 },
  ],
  override: { code: 'CONFLICT', field: 'allowConflict', label: 'Book it anyway' }, actions: (row, h) => <CallSheet row={row} onApply={(body) => h.patchValues({ callSheet: { ...h.values.callSheet, body } })} />,
}

function InvoiceActions({ row, refresh, close }: { row: Invoice; refresh: () => void; close: () => void }) {
  const send = useMutation({ mutationFn: () => api.post<{ status: string }>(`/admin/invoices/${row._id}/send`), onSuccess: (d) => { toast(d.status === 'sent' ? 'Invoice emailed' : 'Marked as sent. No mail provider is set up, so the email is in the mail log'); refresh(); close() }, onError: toastError })
  const pay = useMutation({ mutationFn: () => api.patch(`/admin/invoices/${row._id}`, { status: 'paid' }), onSuccess: () => { toast('Marked as paid'); refresh(); close() }, onError: toastError })
  return <><a href={`${api.base}/admin/invoices/${row._id}/pdf`} target="_blank" rel="noreferrer" className={buttonClass('outline')}>PDF</a>{row.status !== 'void' && <Button onClick={() => send.mutate()} disabled={send.isPending}>Email it</Button>}{['sent', 'partial'].includes(row.status) && <Button onClick={() => pay.mutate()}>Mark paid</Button>}</>
}
export const invoices: Resource = {
  path: 'invoices', title: 'Invoices', singular: 'invoice', wide: true, name: (i: Invoice) => i.number, empty: { clientId: '', items: [{ description: '', qty: 1, unitPricePKR: 0 }], discountPKR: 0, advancePercent: 50, advancePaidPKR: 0, status: 'draft' },
  filters: [{ key: 'status', label: 'Status', options: [['draft', 'Draft'], ['sent', 'Sent'], ['partial', 'Part paid'], ['paid', 'Paid'], ['void', 'Void']] }],
  columns: [{ label: 'Number', render: (i: Invoice) => <span className="meta text-[13px]">{i.number}</span> }, { label: 'Client', render: (i: Invoice) => i.clientId?.name ?? '—' }, { label: 'Project', render: (i: Invoice) => i.clientProjectId?.title ?? '—' }, { label: 'Total', render: (i) => <span className="meta">{pkr(i.totalPKR)}</span> }, { label: 'Due', render: (i) => <span className="meta">{shortDate(i.dueAt)}</span> }, { label: 'Status', render: (i) => <Status value={i.status} /> }],
  fields: [
    { key: 'clientId', label: 'Client', ...clientRef }, { key: 'clientProjectId', label: 'Project', ...projectRef, filter: (v) => { const c = typeof v.clientId === 'object' ? v.clientId?._id : v.clientId; return c ? `&clientId=${c}` : '' } },
    { key: 'items', label: 'Lines', type: 'repeat', add: 'Add line', empty: { description: '', qty: 1, unitPricePKR: 0 }, fields: [{ key: 'description', label: 'Description', type: 'text', full: true }, { key: 'qty', label: 'Quantity', type: 'number', min: 0, step: 0.5 }, { key: 'unitPricePKR', label: 'Unit price, PKR', type: 'number', min: 0 }] },
    { key: 'discountPKR', label: 'Discount, PKR', type: 'number', min: 0 }, { key: 'advancePercent', label: 'Advance %', type: 'number', min: 0, max: 100 }, { key: 'advancePaidPKR', label: 'Paid so far, PKR', type: 'number', min: 0 }, { key: 'dueAt', label: 'Due', type: 'date' },
    { key: 'status', label: 'Status', type: 'select', options: [['draft', 'Draft'], ['sent', 'Sent'], ['partial', 'Part paid'], ['paid', 'Paid'], ['void', 'Void']] }, { key: 'paymentNote', label: 'How to pay', hint: 'blank = from settings', type: 'textarea', rows: 3 },
  ],
  header: (i: Invoice) => <p className="meta mb-4 border border-line p-3">Subtotal {pkr(i.subtotalPKR)} · Total <b>{pkr(i.totalPKR)}</b> · Balance {pkr(i.totalPKR - i.advancePaidPKR)}</p>, actions: (row, h) => <InvoiceActions row={row} refresh={h.refresh} close={h.close} />,
}

export const clientProjects: Resource = {
  path: 'client-projects', title: 'Delivery', singular: 'project', name: (p) => p.title, empty: { clientId: '', title: '', revisionsIncluded: 2, revisionsUsed: 0, downloadBeforePayment: false }, filters: [{ key: 'isArchived', label: 'Archived', options: [['false', 'No'], ['true', 'Yes']] }],
  columns: [
    { label: 'Project', render: (p: ClientProject) => <Link to={`/admin/delivery/${p._id}`} className="underline-offset-4 hover:underline">{p.title}</Link> }, { label: 'Client', render: (p: ClientProject) => p.clientId?.name ?? '—' }, { label: 'Stage', render: (p) => <Status value={p.stage} /> },
    { label: 'Revisions', render: (p) => <span className={`meta ${p.revisionsUsed > p.revisionsIncluded ? 'text-bad' : ''}`}>{p.revisionsUsed} of {p.revisionsIncluded}</span> }, { label: 'Delivery', render: (p) => <span className="meta">{shortDate(p.expectedDeliveryAt)}</span> },
  ],
  fields: [
    { key: 'title', label: 'Title', type: 'text' }, { key: 'clientId', label: 'Client', ...clientRef }, { key: 'description', label: 'Description', type: 'textarea' }, { key: 'expectedDeliveryAt', label: 'Expected delivery', type: 'date' }, { key: 'revisionsIncluded', label: 'Revisions included', type: 'number', min: 0 }, { key: 'revisionsUsed', label: 'Revisions used', type: 'number', min: 0 },
    { key: 'projectId', label: 'Portfolio entry', type: 'ref', path: 'projects', title: (p: AdminProject) => p.title }, { key: 'downloadBeforePayment', label: 'Allow downloads before payment', type: 'toggle' }, { key: 'isArchived', label: 'Archived', hint: 'hidden from the client', type: 'toggle' },
    { key: 'contract.terms', label: 'Terms the client accepts', hint: 'changing them asks again', type: 'textarea', rows: 8 }, { key: 'statusSummary.text', label: 'Status line in the portal', type: 'text', full: true },
  ],
  actions: (row) => <Link to={`/admin/delivery/${row._id}`} className={buttonClass('outline')}>Open workspace</Link>,
}
