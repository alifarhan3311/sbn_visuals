import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { fieldErrors, FormFields, toPayload, type FieldSpec } from '../Form'
import { Failed, Loading, PageHead, Panel, toast } from '../ui'

const LABEL: Record<string, string> = { hero: 'Ident (top)', work: 'The Bin (work)', gallery: 'Gallery', services: 'The Rack (services)', process: 'The Cut (process)', studio: 'The Suite (studio)', export: 'Export (contact)' }
const GROUPS: [string, FieldSpec[]][] = [
  ['Brand and contact', [{ key: 'brandName', label: 'Brand name', type: 'text' }, { key: 'tagline', label: 'Tagline', type: 'text' }, { key: 'ownerName', label: 'Owner', type: 'text' }, { key: 'ownerTitle', label: 'Owner title', type: 'text' }, { key: 'phone', label: 'Phone', type: 'text' }, { key: 'whatsapp', label: 'WhatsApp', hint: '923001234567', type: 'text' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'address', label: 'Address', type: 'text' }, { key: 'mapsUrl', label: 'Google Maps link', type: 'text', full: true }, { key: 'geo.lat', label: 'Latitude', type: 'number', step: 0.000001 }, { key: 'geo.lng', label: 'Longitude', type: 'number', step: 0.000001 }, { key: 'socials', label: 'Social accounts', type: 'repeat', add: 'Add account', empty: { platform: 'Instagram', url: '' }, fields: [{ key: 'platform', label: 'Platform', type: 'text' }, { key: 'url', label: 'Link', type: 'text' }] }]],
  ['Showreel and profile', [{ key: 'showreel', label: 'Showreel', type: 'media', kind: 'video' }, { key: 'showreelVertical', label: 'Showreel for phones, vertical', type: 'media', kind: 'video' }, { key: 'portrait', label: 'Portrait', type: 'media', kind: 'image' }, { key: 'deckPdfUrl', label: 'Company profile PDF link', type: 'text', full: true }]],
  ['Announcement and search', [{ key: 'announcement.isActive', label: 'Show announcement bar', type: 'toggle' }, { key: 'announcement.text', label: 'Announcement', type: 'text' }, { key: 'announcement.href', label: 'Announcement link', type: 'text' }, { key: 'seo.title', label: 'Search title', type: 'text' }, { key: 'seo.description', label: 'Search description', type: 'textarea', rows: 2 }, { key: 'seo.ogImage', label: 'Share image', type: 'media', kind: 'image' }]],
  ['Invoices', [{ key: 'paymentNote', label: 'How to pay', hint: 'bank, Easypaisa, JazzCash', type: 'textarea' }]],
  ['AI', [{ key: 'ai.enabled', label: 'AI features on', hint: 'Everything falls back to a normal form or search when off', type: 'toggle' }, { key: 'ai.dailyTokenBudget', label: 'Daily token budget', type: 'number', min: 0 }]],
  ['Maintenance', [{ key: 'maintenanceMode', label: 'Maintenance mode', hint: 'Visitors see a holding page with your contact details', type: 'toggle' }]],
]

export default function Settings() {
  const { data, error } = useQuery({ queryKey: ['admin', 'settings'], queryFn: () => api.get<Record<string, any>>('/admin/settings') })
  if (error) return <Failed error={error} />
  return data ? <Form initial={data} /> : <Loading />
}

function Form({ initial }: { initial: Record<string, any> }) {
  const client = useQueryClient()
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const order: string[] = values.sectionOrder
  const save = useMutation({
    mutationFn: () => api.put('/admin/settings', { ...toPayload(values, GROUPS.flatMap(([, f]) => f)), sectionOrder: order, sectionVisibility: values.sectionVisibility ?? {}, replySamples: (values.replySamples ?? []).filter((s: string) => s.trim()) }),
    onSuccess: () => { toast('Settings saved'); setSaved(values); void client.invalidateQueries({ queryKey: ['admin', 'settings'] }); void client.invalidateQueries({ queryKey: ['public'] }) },
  })
  const move = (from: number, to: number) => { const next = [...order]; next.splice(to, 0, ...next.splice(from, 1)); setValues({ ...values, sectionOrder: next }) }
  const errors = fieldErrors(save.error)
  return (
    <>
      <PageHead title="Settings"><Button variant="primary" disabled={values === saved || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : values === saved ? 'Saved' : 'Save changes'}</Button></PageHead>
      {save.isError && <p role="alert" className="mb-4 border border-bad/60 p-3">{save.error.message}</p>}
      <div className="grid max-w-4xl gap-4">
        {GROUPS.slice(0, 2).map(([title, fields]) => <Panel key={title} title={title}><FormFields fields={fields} values={values} onChange={setValues} errors={errors} /></Panel>)}
        <Panel title="Sections on the site">
          <ul>{order.map((s, i) => (
            <li key={s} className="flex items-center gap-2 border-b border-line py-1 last:border-0">
              <button type="button" aria-label={`Move ${LABEL[s]} up`} disabled={i === 0} onClick={() => move(i, i - 1)} className="meta size-9 disabled:opacity-20">▲</button><button type="button" aria-label={`Move ${LABEL[s]} down`} disabled={i === order.length - 1} onClick={() => move(i, i + 1)} className="meta size-9 disabled:opacity-20">▼</button>
              <span className="mr-auto">{LABEL[s]}</span><label className="flex min-h-9 cursor-pointer items-center gap-2"><input type="checkbox" checked={values.sectionVisibility?.[s] !== false} onChange={(e) => setValues({ ...values, sectionVisibility: { ...values.sectionVisibility, [s]: e.target.checked } })} className="size-4 accent-scope" />Visible</label>
            </li>
          ))}</ul>
        </Panel>
        {GROUPS.slice(2).map(([title, fields]) => <Panel key={title} title={title}><FormFields fields={fields} values={values} onChange={setValues} errors={errors} /></Panel>)}
        <Panel title="Your tone for AI replies"><p className="mb-3 text-muted">Paste up to 8 real replies you have sent. AI drafts copy their style. Leave out client names and numbers.</p><FormFields errors={errors} values={{ s: (values.replySamples ?? []).map((t: string) => ({ t })) }} onChange={(v) => setValues({ ...values, replySamples: v.s.map((x: { t: string }) => x.t) })} fields={[{ key: 's', label: 'Replies', type: 'repeat', add: 'Add reply', empty: { t: '' }, fields: [{ key: 't', label: 'Reply', type: 'textarea' }] }]} /></Panel>
      </div>
    </>
  )
}
