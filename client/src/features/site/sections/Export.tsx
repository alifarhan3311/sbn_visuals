import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { DatePicker } from '@/components/forms/DatePicker'
import { Field } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { Lines } from '@/components/ui/Reveal'
import { GUTTER, Section } from '@/components/ui/Section'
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

function Sent({ done }: { done: boolean }) {
  const heading = useRef<HTMLParagraphElement>(null)
  useEffect(() => { if (done) heading.current?.focus() }, [done])
  return (
    <div className="flex min-h-96 flex-col justify-end ticks bg-panel p-8 sm:p-10" role="status">
      <p ref={heading} tabIndex={-1} className="display text-[clamp(2.250rem,5vw,4rem)]">{done ? 'Got it. Talk soon!' : 'Sending…'}</p>
      {done && <p className="mt-4 text-lg">We reply within 24 hours.</p>}
    </div>
  )
}

function Direct({ label, value, href, display }: { label: string; value: string; href: string; display?: string }) {
  const { copied, copy } = useCopy()
  return (
    <div className="rule-x grid grid-cols-[1fr_auto] items-center gap-x-4 py-4">
      <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="group">
        <span className="block text-base text-muted">{label}</span><span className="text-lg leading-6 break-words group-hover:underline">{display ?? value}</span>
      </a>
      <button type="button" onClick={() => void copy(value)} aria-label={`Copy ${label.toLowerCase()}`} className="min-h-11 border border-line px-4 text-sm hover:bg-paper hover:text-ink">{copied ? 'Copied' : 'Copy'}</button>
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
  const mailto = `mailto:${settings?.email ?? ''}?subject=${encodeURIComponent('Project enquiry')}&body=${encodeURIComponent(watch('message'))}`
  const pkg = packages?.find((p) => p.tier === tier)

  return (
    <Section
      id="export" title="Book a shoot" intro="Tell us what you know and leave the rest. Sadiq reads every one."
      bleed={<div className={`${GUTTER} pt-6 pb-20 text-center lg:pb-28`}><p className="rise display text-[clamp(1.75rem,3.4vw,3.5rem)]">You have a date.</p><p className="grows display text-[clamp(5rem,15vw,17rem)] leading-[0.85]">Let’s film it.</p></div>}
    >
      <div className="grid gap-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)] lg:gap-16">
        <div>
          {children}
          {send.isPending || send.isSuccess ? <Sent done={send.isSuccess} /> : (
            <form noValidate onSubmit={(e) => void submit(e)} className="border border-line p-5 sm:p-8">
              {(pkg || brief) && (
                <div className="mb-6 flex flex-wrap gap-2">
                  {pkg && <button type="button" onClick={() => setTier(undefined)} className="bracket min-h-11 text-safelight" aria-label={`Remove ${pkg.name} package`}>{pkg.name} package ✕</button>}
                  {brief && <button type="button" onClick={() => setBrief(undefined)} className="bracket min-h-11 text-safelight" aria-label="Remove brief">Brief attached ✕</button>}
                </div>
              )}
              <div className="fields grid gap-6 sm:grid-cols-2">
                <Field label="Your name" error={errors.name?.message}>{(p) => <input {...p} {...register('name')} autoComplete="name" />}</Field>
                <Field label="Phone or WhatsApp" hint="optional">{(p) => <input {...p} type="tel" autoComplete="tel" {...register('phone')} />}</Field>
                <Field label="Email" error={errors.email?.message}>{(p) => <input {...p} type="email" autoComplete="email" {...register('email')} />}</Field>
                <Field label="What are you planning?">{(p) => (
                  <select {...p} {...register('serviceSlug', { onChange: (e) => setService(e.target.value) })}>
                    <option value="">Not sure yet</option>{services?.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
                  </select>)}
                </Field>
                <Field label="Shoot date" hint="optional">{(p) => <Controller control={control} name="shootDate" render={({ field }) => <DatePicker id={p.id} value={field.value} onChange={field.onChange} blocked={availability?.blocked ?? []} />} />}</Field>
                <Field label="Budget">{(p) => <select {...p} {...register('budgetRange')}>{BUDGET_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>
                <Field label="How many locations?" error={errors.locationCount?.message}>{(p) => <input {...p} type="number" min={1} max={50} {...register('locationCount', { valueAsNumber: true })} />}</Field>
                <Field label="Tell us more" hint="optional" className="sm:col-span-2">{(p) => <textarea {...p} rows={5} {...register('message')} />}</Field>
              </div>
              <div aria-hidden className="absolute -left-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" {...register('website')} /></label></div>
              {picked && <AddOns serviceSlug={picked} tier={tier} locationCount={Number(locations) || 1} brief={brief} notes={watch('message')} chosen={addOns} onChange={setAddOns} onUpgrade={setTier} />}
              {send.isError && (
                <p role="alert" className="mt-6 border border-bad/60 p-4">{(send.error as ApiError).message} You can also <a className="underline" href={mailto}>email us directly</a>.</p>
              )}
              <Button type="submit" variant="primary" className="mt-6 min-h-14 w-full">Send</Button>
            </form>
          )}
        </div>
        <div>
          <Lines as="h3" lines={['Or reach us directly']} className="text-4xl" />
          {settings && (
            <div className="mt-6 border-b border-line">
              <Direct label="Phone" value={settings.phone} href={`tel:+${settings.whatsapp}`} />
              <Direct label="WhatsApp" value={`https://wa.me/${settings.whatsapp}`} display="Message on WhatsApp" href={`https://wa.me/${settings.whatsapp}`} />
              <Direct label="Email" value={settings.email} href={`mailto:${settings.email}`} />
              <Direct label="Address" value={settings.address} href={settings.mapsUrl} />
            </div>
          )}
        </div>
      </div>
    </Section>
  )
}
