import { useQuery } from '@tanstack/react-query'
import { useDeferredValue, useEffect, useState } from 'react'
import { track } from '@/lib/analytics'
import { api } from '@/lib/api'
import { pkr } from '@/lib/format'
import type { AddOn, Brief } from '@/types/api'

interface Result { items: AddOn[]; nudge: { from: string; to: string; tier: 1 | 2 | 3; reason: string } | null }

/** Priced extras from the database for the chosen service, plus an honest note when the scope outgrows the package. */
export function AddOns({ serviceSlug, tier, locationCount, brief, notes, chosen, onChange, onUpgrade }: {
  serviceSlug: string; tier?: number; locationCount: number; brief?: Brief; notes: string; chosen: string[]
  onChange: (names: string[]) => void; onUpgrade: (tier: 1 | 2 | 3) => void
}) {
  const [dismissed, setDismissed] = useState(false)
  const text = useDeferredValue(notes.length > 20 ? notes.slice(0, 500) : '')
  const input = { serviceSlug, packageTier: tier, locationCount, deliverables: brief?.deliverables ?? [], text }
  const { data } = useQuery({
    queryKey: ['addons', serviceSlug, tier, locationCount, input.deliverables.join(), text.split(/\s+/).length >> 3],
    queryFn: () => api.post<Result>('/ai/addons', input), placeholderData: (previous) => previous, retry: false,
  })
  const shown = Boolean(data?.items.length)
  useEffect(() => { if (shown) track('addon_viewed', { serviceSlug }) }, [shown, serviceSlug])
  if (!data) return null
  return (
    <>
      {data.nudge && !dismissed && (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 border border-muted/50 p-4">
          <p className="flex-1 basis-64">{data.nudge.to} may fit better. {data.nudge.reason}.</p>
          <button type="button" onClick={() => onUpgrade(data.nudge!.tier)} className="meta min-h-10 underline underline-offset-4">Switch to {data.nudge.to}</button>
          <button type="button" onClick={() => setDismissed(true)} className="meta min-h-10 text-muted hover:text-paper">Keep {data.nudge.from}</button>
        </div>
      )}
      {shown && (
        <fieldset className="mt-6">
          <legend className="meta mb-2">ADD TO THIS EXPORT <span className="text-muted">optional</span></legend>
          <div className="border-b border-line">
            {data.items.map((a) => (
              <label key={a.name} className="grid cursor-pointer grid-cols-[auto_1fr_auto] items-start gap-x-4 border-t border-line py-3">
                <input type="checkbox" checked={chosen.includes(a.name)} onChange={(e) => onChange(e.target.checked ? [...chosen, a.name] : chosen.filter((n) => n !== a.name))} className="mt-1 size-4 accent-paper" />
                <span><span className="block font-semibold">{a.name}</span><span className="block text-sm leading-5 text-muted">{a.reason}</span></span>
                <span className="meta mt-1">{pkr(a.pricePKR)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </>
  )
}
