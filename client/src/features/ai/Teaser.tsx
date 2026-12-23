import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { sessionId, storage } from '@/lib/analytics'
import { api } from '@/lib/api'
import { useExport } from '../site/exportStore'

interface Concept { hook: string; shots: { title: string; description: string; camera: string }[] }
const KEY = 'sbn:teaser'
const saved = (): Concept | null => { try { return JSON.parse(storage.get(KEY, 'session') ?? 'null') } catch { return null } }

/** One concept per visit. It stays on screen for the rest of the visit. */
export function Teaser({ onDone }: { onDone: () => void }) {
  const { brief, setBrief } = useExport()
  const [brand, setBrand] = useState('')
  const [concept, setConcept] = useState(saved)
  const run = useMutation({ mutationFn: () => api.post<Concept>('/ai/teaser', { brand, sessionId }), onSuccess: (c) => { storage.set(KEY, JSON.stringify(c), 'session'); setConcept(c) } })
  if (concept) {
    return (
      <div>
        <p className="meta text-muted">A starting idea, not a finished concept</p><p className="display mt-3 text-3xl leading-[1]">{concept.hook}</p>
        <ol className="mt-6 border-b border-line">{concept.shots.map((s, i) => <li key={i} className="grid gap-x-4 border-t border-line py-3 sm:grid-cols-[4rem_1fr]"><span className="meta pt-1 text-muted">Shot {i + 1}</span><div><p className="font-semibold">{s.title}</p><p>{s.description}</p><p className="meta mt-1 text-muted">{s.camera}</p></div></li>)}</ol>
        <Button variant="solid" className="mt-4" onClick={() => { setBrief({ audience: '', deliverables: [], formats: [], timeline: '', rawInput: brand, references: [], ...brief, objective: brief?.objective || `Develop this idea: ${concept.hook}`, shotTypes: concept.shots.map((s) => `${s.title}: ${s.description}`.slice(0, 200)) }); onDone() }}>Get the full treatment</Button>
      </div>
    )
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); run.mutate() }}>
      <label htmlFor="ts-brand" className="block text-lg leading-6 font-semibold">What does your brand sell, and to whom?</label><p className="mt-1 mb-3 text-muted">You get one three-shot idea to react to.</p>
      <textarea id="ts-brand" rows={3} minLength={5} maxLength={600} required value={brand} onChange={(e) => setBrand(e.target.value)} className={inputClass} />
      {run.isError && <p role="alert" className="mt-4 border border-bad/60 p-3">{run.error.message}</p>}
      <Button type="submit" variant="solid" className="mt-3" disabled={run.isPending || brand.trim().length < 5}>{run.isPending ? 'Sketching…' : 'Sketch a concept'}</Button>
    </form>
  )
}
