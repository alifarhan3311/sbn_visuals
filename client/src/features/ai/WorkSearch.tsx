import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { sessionId, track } from '@/lib/analytics'
import { api } from '@/lib/api'
import { readIntent, useIntent } from '@/lib/intent'
import type { Project } from '@/types/api'

export interface SearchResults { items: Project[]; reasons: Record<string, string> }

/** Describe a need, get matching work with a reason for each. Works by plain word matching when AI is off. */
export function WorkSearch({ results, onResults }: { results: SearchResults | null; onResults: (r: SearchResults | null) => void }) {
  const [q, setQ] = useState('')
  const suggest = useIntent((s) => s.suggest)
  const run = useMutation({ mutationFn: () => api.post<SearchResults>('/ai/search', { q, sessionId }), onSuccess: (r) => { onResults(r); suggest(readIntent(q)) }, onMutate: () => track('ai_search') })
  return (
    <form role="search" className="w-full max-w-md lg:w-md" onSubmit={(e) => { e.preventDefault(); if (q.trim().length > 1) run.mutate() }}>
      <label htmlFor="ws-q" className="mb-2 block text-base text-muted">Looking for something?</label>
      <div className="flex gap-2"><input id="ws-q" type="search" maxLength={300} placeholder="outdoor wedding, warm light" value={q} onChange={(e) => setQ(e.target.value)} className={inputClass} /><Button type="submit" variant="outline" disabled={run.isPending}>{run.isPending ? 'Finding…' : 'Find'}</Button></div>
      {run.isError && <p role="alert" className="mt-2 text-sm text-bad">{run.error.message}</p>}
      {results && <button type="button" onClick={() => { onResults(null); setQ('') }} className="meta mt-2 min-h-10 underline underline-offset-4">Clear search</button>}
    </form>
  )
}
