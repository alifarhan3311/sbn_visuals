import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker } from '@/components/forms/DatePicker'
import { Field } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Section } from '@/components/ui/Section'
import { useCopy } from '@/hooks/useCopy'
import { useAvailability, usePackages, useServices, useSettings } from '@/hooks/useSite'
import { sessionId, source, track } from '@/lib/analytics'
import { api, ApiError } from '@/lib/api'
import { BUDGET_OPTIONS, type BudgetRange } from '@/lib/options'
import { useExport } from '../exportStore'
import { AddOns } from '@/features/ai/AddOns'
import { intent } from '@/lib/intent'

// The site's security policy forbids generated code, so zod must not probe for it.
z.config({ jitless: true })
const schema = z.object({
  projectName: z.string().trim().max(160),
  name: z.string().trim().min(1, 'Tell us your name').max(120),
  serviceSlug: z.string(),
  budgetRange: z.string(),
  shootDate: z.string(),
  locationCount: z.number({ error: 'Enter a number' }).int().min(1, 'At least 1').max(50),
  email: z.email('Enter an email address we can reply to'),
  phone: z.string().trim().max(40),
  message: z.string().trim().max(4000),
  website: z.string(),
})
type Values = z.infer<typeof schema>

const LOG = ['Analyzing sequence…', 'Encoding brief…', 'Writing file…']

function RenderLog({ status }: { status: 'pending' | 'success' }) {
  const [step, setStep] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setStep((s) => Math.min(s + 1, LOG.length - 1)), 500)
    return () => clearInterval(timer)
  }, [])
  const done = status === 'success' && step === LOG.length - 1
  const heading = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (done) heading.current?.focus() }, [done])
  return (
    <div className="flex min-h-96 flex-col justify-end border border-line bg-ink p-6 font-mono text-[14px]" role="status">
      {LOG.slice(0, step + 1).map((line, i) => <p key={line} className={i < step || done ? 'text-muted' : ''}>{line}{(i < step || done) && ' done'}</p>)}
      <div className="my-6 h-1 bg-line"><div className="h-full bg-scope transition-[width] duration-500" style={{ width: `${done ? 100 : (step + 1) * 30}%` }} /></div>
      {done && <p ref={heading} tabIndex={-1} className="display text-4xl leading-[1] sm:text-5xl">Render complete — we'll reply within 24h</p>}
    </div>
  )
}

function Direct({ label, value, href, display }: { label: string; value: string; href: string; display?: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="meta grid grid-cols-[1fr_auto] items-center gap-x-4 border-t border-line py-3 text-[13px] leading-5">
      <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="group">
        <span className="block text-muted">{label}</span><span className="break-words group-hover:underline">{display ?? value}</span>
      </a>
      <button type="button" onClick={() => void copy(value)} aria-label={`Copy ${label.toLowerCase()}`} className="h-10 w-24 border border-line text-muted hover:text-paper">{copied ? 'COPIED ✓' : 'COPY'}</button>
      <span role="status" className="sr-only">{copied ? `${label} copied` : ''}</span>
    </div>
  )
}

export function Export({ children }: { children?: ReactNode }) {
  const { data: settings } = useSettings()
  const { data: services } = useServices()
  const { data: packages } = usePackages()
  const { data: availability } = useAvailability()
  const { service, tier, brief, date, locations: planned, setService, setTier, setBrief } = useExport()
  const [addOns, setAddOns] = useState<string[]>([])
  const lastSubmit = useRef(0)
  const { register, handleSubmit, control, setValue, watch, formState: { errors } } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { projectName: '', name: '', serviceSlug: service, budgetRange: 'unsure', shootDate: '', locationCount: 1, email: '', phone: '', message: '', website: '' },
  })
  const picked = watch('serviceSlug')
  const locations = watch('locationCount')
  useEffect(() => { if (services?.some((s) => s.slug === service)) setValue('serviceSlug', service) }, [service, services, setValue])

  useEffect(() => { if (date) setValue('shootDate', date) }, [date, setValue])
  useEffect(() => { if (planned) setValue('locationCount', planned) }, [planned, setValue])

  const send = useMutation({
    mutationFn: (v: Values) => api.post('/public/leads', {
      ...v, budgetRange: v.budgetRange as BudgetRange, shootDate: v.shootDate || undefined, serviceSlug: v.serviceSlug || undefined,
      packageTier: tier, brief, addOnNames: addOns, sessionId, source: { ...source, intent: intent.current() ?? undefined },
    }),
    onSuccess: () => { track('form_submit', { serviceSlug: picked || undefined }); if (addOns.length) track('addon_accepted', { meta: { names: addOns.join(', ').slice(0, 300) } }) },
  })
  const submit = handleSubmit((v) => {
    if (Date.now() - lastSubmit.current < 3000) return
    lastSubmit.current = Date.now()
    send.mutate(v)
  })
  const mailto = `mailto:${settings?.email ?? ''}?subject=${encodeURIComponent(`Project enquiry: ${watch('projectName') || 'new project'}`)}&body=${encodeURIComponent(watch('message'))}`
  const pkg = packages?.find((p) => p.tier === tier)

  return (
    <Section id="export" label="C06_EXPORT" title={['Export', 'your idea']} intro="Set what you know and leave the rest. Sadiq reads every one.">
      <div className="grid gap-16 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-24">
        <div>
          {children}
          {send.isPending || send.isSuccess ? <RenderLog status={send.isSuccess ? 'success' : 'pending'} /> : (
            <form noValidate onSubmit={(e) => void submit(e)} className="border border-line bg-panel p-4 sm:p-6">
              {(pkg || brief) && (
                <div className="meta mb-6 flex flex-wrap gap-2">
                  {pkg && <button type="button" onClick={() => setTier(undefined)} className="min-h-10 border border-muted/60 px-3" aria-label={`Remove ${pkg.name} package`}>PRESET: {pkg.name.toUpperCase()} ✕</button>}
                  {brief && <button type="button" onClick={() => setBrief(undefined)} className="min-h-10 border border-muted/60 px-3" aria-label="Remove brief">BRIEF ATTACHED ✕</button>}
                </div>
              )}
              <div className="grid gap-6 sm:grid-cols-2">
                <Field label="PROJECT NAME" hint="optional">{(p) => <input {...p} {...register('projectName')} maxLength={160} />}</Field>
                <Field label="YOUR NAME" error={errors.name?.message}>{(p) => <input {...p} {...register('name')} autoComplete="name" />}</Field>
                <Field label="CODEC" hint="service">{(p) => (
                  <select {...p} {...register('serviceSlug', { onChange: (e) => setService(e.target.value) })}>
                    <option value="">Not sure yet</option>{services?.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                  </select>)}
                </Field>
                <Field label="BITRATE" hint="budget">{(p) => <select {...p} {...register('budgetRange')}>{BUDGET_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
                <Field label="SHOOT DATE" hint="optional">{(p) => <Controller control={control} name="shootDate" render={({ field }) => <DatePicker id={p.id} value={field.value} onChange={field.onChange} blocked={availability?.blocked ?? []} />} />}</Field>
                <Field label="LOCATIONS" error={errors.locationCount?.message}>{(p) => <input {...p} type="number" min={1} max={50} {...register('locationCount', { valueAsNumber: true })} />}</Field>
                <Field label="DESTINATION" hint="your email" error={errors.email?.message}>{(p) => <input {...p} type="email" autoComplete="email" {...register('email')} />}</Field>
                <Field label="PHONE" hint="optional">{(p) => <input {...p} type="tel" autoComplete="tel" {...register('phone')} />}</Field>
                <Field label="NOTES" hint="optional" className="sm:col-span-2">{(p) => <textarea {...p} rows={5} {...register('message')} />}</Field>
              </div>
              <div aria-hidden className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label></div>
              {picked && <AddOns serviceSlug={picked} tier={tier} locationCount={Number(locations) || 1} brief={brief} notes={watch('message')} chosen={addOns} onChange={setAddOns} onUpgrade={setTier} />}
              {send.isError && (
                <p role="alert" className="mt-6 border border-bad/60 p-4">{(send.error as ApiError).message} You can also <a className="underline" href={mailto}>email us directly</a>.</p>
              )}
              <Button type="submit" variant="primary" className="mt-6 min-h-14 w-full text-base">Start render</Button>
            </form>
          )}
        </div>
        <div>
          <h3 className="display text-4xl">Direct lines</h3>
          {settings && (
            <div className="mt-6 border-b border-line">
              <Direct label="PHONE" value={settings.phone} href={`tel:+${settings.whatsapp}`} />
              <Direct label="WHATSAPP" value={`https://wa.me/${settings.whatsapp}`} display="Message on WhatsApp" href={`https://wa.me/${settings.whatsapp}`} />
              <Direct label="EMAIL" value={settings.email} href={`mailto:${settings.email}`} />
              <Direct label="ADDRESS" value={settings.address} href={settings.mapsUrl} />
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}
