import { useQuery } from '@tanstack/react-query'
import { Field, inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { api, ApiError } from '@/lib/api'
import type { Page } from '@/types/admin'
import type { Media } from '@/types/api'
import { MediaField, MediaListField } from './MediaPicker'

type Values = Record<string, any>
interface Base { key: string; label: string; hint?: string; full?: boolean; show?: (v: Values) => boolean }
export type FieldSpec = Base & (
  | { type: 'text' | 'textarea' | 'date' | 'email' | 'slug'; rows?: number; max?: number }
  | { type: 'number'; min?: number; max?: number; step?: number }
  | { type: 'toggle' } | { type: 'tags' } | { type: 'lines' }
  | { type: 'select'; options: readonly (readonly [string | number, string])[]; numeric?: boolean }
  | { type: 'multi'; options: readonly (readonly [string, string])[] }
  | { type: 'ref'; path: string; title: (doc: any) => string; filter?: (v: Values) => string }
  | { type: 'media'; kind?: 'image' | 'video' } | { type: 'mediaList' }
  | { type: 'repeat'; fields: FieldSpec[]; empty: Values; add: string }
)

const read = (o: Values, path: string) => path.split('.').reduce<any>((v, k) => v?.[k], o)
export const write = (o: Values, path: string, value: unknown): Values => {
  const [head, ...rest] = path.split('.')
  return { ...o, [head!]: rest.length ? write(o[head!] ?? {}, rest.join('.'), value) : value }
}
const refId = (v: any) => (v && typeof v === 'object' ? v._id : v) ?? ''

/** Turns populated records back into ids, which is what the API takes. */
export function toPayload(values: Values, fields: FieldSpec[]): Values {
  let out: Values = {}
  for (const f of fields) {
    let v = read(values, f.key)
    if (v === undefined) continue
    if (f.type === 'media' || f.type === 'ref') v = refId(v) || null
    if (f.type === 'mediaList') v = (v as Media[]).map((m) => m._id)
    if (f.type === 'repeat') v = (v as Values[]).map((row) => toPayload(row, f.fields))
    if (f.type === 'lines' || f.type === 'tags') v = (v as string[]).map((s) => s.trim()).filter(Boolean)
    if (f.type === 'number' && v === '') v = null
    out = write(out, f.key, v)
  }
  return out
}

function RefSelect({ spec, values, value, onChange, ...props }: { spec: Extract<FieldSpec, { type: 'ref' }>; values: Values; value: string; onChange: (v: string) => void; id: string; className: string }) {
  const extra = spec.filter?.(values) ?? ''
  const { data } = useQuery({ queryKey: ['admin', 'ref', spec.path, extra], queryFn: () => api.get<Page<any>>(`/admin/${spec.path}?limit=200${extra}`) })
  return <select {...props} value={value} onChange={(e) => onChange(e.target.value)}><option value="">None</option>{data?.items.map((d) => <option key={d._id} value={d._id}>{spec.title(d)}</option>)}</select>
}

export function FormFields({ fields, values, onChange, errors, prefix = '' }: { fields: FieldSpec[]; values: Values; onChange: (values: Values) => void; errors: Record<string, string>; prefix?: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f) => {
        if (f.show && !f.show(values)) return null
        const value = read(values, f.key)
        const set = (v: unknown) => onChange(write(values, f.key, v))
        const error = errors[prefix + f.key]
        const span = f.full || ['textarea', 'lines', 'mediaList', 'repeat', 'multi', 'media'].includes(f.type) ? 'sm:col-span-2' : ''
        if (f.type === 'toggle') {
          return <label key={f.key} className={`flex min-h-11 cursor-pointer items-center gap-3 self-end ${span}`}><input type="checkbox" checked={Boolean(value)} onChange={(e) => set(e.target.checked)} className="size-4 accent-scope" /><span>{f.label}{f.hint && <span className="block text-sm leading-5 text-muted">{f.hint}</span>}</span></label>
        }
        if (f.type === 'multi') {
          const list: string[] = value ?? []
          return <fieldset key={f.key} className={span}><legend className="meta mb-2">{f.label}</legend><div className="flex flex-wrap gap-4">{f.options.map(([v, l]) => <label key={v} className="flex min-h-8 cursor-pointer items-center gap-2"><input type="checkbox" checked={list.includes(v)} onChange={(e) => set(e.target.checked ? [...list, v] : list.filter((x) => x !== v))} className="size-4 accent-scope" />{l}</label>)}</div></fieldset>
        }
        if (f.type === 'media' || f.type === 'mediaList') {
          return <fieldset key={f.key} className={f.type === 'media' && !f.full ? 'sm:col-span-1' : span}><legend className="meta mb-2">{f.label}</legend>{f.type === 'media' ? <MediaField label={f.label} type={f.kind} value={value} onChange={set} /> : <MediaListField value={value ?? []} onChange={set} />}</fieldset>
        }
        if (f.type === 'repeat') {
          const rows: Values[] = value ?? []
          return (
            <fieldset key={f.key} className={span}>
              <legend className="meta mb-2">{f.label}</legend>
              {rows.map((row, i) => (
                <div key={i} className="mb-2 border border-line p-3">
                  <FormFields fields={f.fields} values={row} errors={errors} prefix={`${prefix}${f.key}.${i}.`} onChange={(next) => set(rows.map((r, n) => (n === i ? next : r)))} />
                  <Button variant="ghost" className="mt-1 !px-0" onClick={() => set(rows.filter((_, n) => n !== i))}>Remove</Button>
                </div>
              ))}
              {error && <p className="mb-2 text-sm text-bad">{error}</p>}
              <Button onClick={() => set([...rows, f.empty])}>{f.add}</Button>
            </fieldset>
          )
        }
        return (
          <Field key={f.key} label={f.label} hint={f.hint} error={error} className={span}>
            {(p) => {
              switch (f.type) {
                case 'textarea': return <textarea {...p} rows={f.rows ?? 4} value={value ?? ''} onChange={(e) => set(e.target.value)} />
                case 'lines': return <textarea {...p} rows={4} value={(value ?? []).join('\n')} onChange={(e) => set(e.target.value.split('\n'))} />
                case 'tags': return <input {...p} value={(value ?? []).join(', ')} onChange={(e) => set(e.target.value.split(/, ?/))} />
                case 'number': return <input {...p} type="number" min={f.min} max={f.max} step={f.step ?? 1} value={value ?? ''} onChange={(e) => set(e.target.value === '' ? '' : Number(e.target.value))} />
                case 'date': return <input {...p} type="date" value={value ? String(value).slice(0, 10) : ''} onChange={(e) => set(e.target.value)} />
                case 'select': return <select {...p} value={value ?? ''} onChange={(e) => set(f.numeric ? (e.target.value ? Number(e.target.value) : null) : e.target.value)}>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                case 'ref': return <RefSelect id={p.id} className={p.className} spec={f} values={values} value={refId(value)} onChange={set} />
                default: return <input {...p} type={f.type === 'email' ? 'email' : 'text'} value={value ?? ''} onChange={(e) => set(e.target.value)} />
              }
            }}
          </Field>
        )
      })}
    </div>
  )
}

export const fieldErrors = (error: unknown): Record<string, string> => Object.fromEntries(((error as ApiError)?.details ?? [])?.map?.((d) => [d.path, d.message]) ?? [])
export { inputClass }
