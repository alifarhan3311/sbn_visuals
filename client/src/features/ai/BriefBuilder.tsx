import { useEffect, useRef, useState } from 'react'
import { inputClass } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { sessionId, track } from '@/lib/analytics'
import { pkr } from '@/lib/format'
import { readIntent, useIntent } from '@/lib/intent'
import { stream } from '@/lib/stream'
import type { Brief } from '@/types/api'
import { useExport } from '../site/exportStore'

interface Question { question: string; suggestions: string[]; number: number; of: number }
interface Result { brief: Brief; serviceSlug: string | null; locationCount: number; package: { name: string; tier: 1 | 2 | 3; startingPricePKR: number; isPlaceholderPricing: boolean } | null }
const LABEL: Record<string, string> = { objective: 'GOAL', audience: 'AUDIENCE', deliverables: 'DELIVERABLES', formats: 'FORMATS', shotTypes: 'SHOTS', references: 'REFERENCES', timeline: 'TIMELINE' }
const MAX_SECONDS = 90

/** Voice note, 90 seconds at most. The recording goes to the server for transcription and is not stored. */
function VoiceButton({ onText, onError }: { onText: (text: string) => void; onError: (message: string) => void }) {
  const [state, setState] = useState<'idle' | 'recording' | 'reading'>('idle')
  const [left, setLeft] = useState(MAX_SECONDS)
  const recorder = useRef<MediaRecorder | null>(null)
  const cancelled = useRef(false)
  useEffect(() => { cancelled.current = false; return () => { cancelled.current = true; if (recorder.current?.state === 'recording') recorder.current.stop() } }, [])
  useEffect(() => {
    if (state !== 'recording') return
    const started = Date.now()
    const timer = setInterval(() => { const l = MAX_SECONDS - Math.floor((Date.now() - started) / 1000); setLeft(l); if (l <= 0) recorder.current?.stop() }, 250)
    return () => clearInterval(timer)
  }, [state])
  if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) return null
  const start = async () => {
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (cancelled.current) return mic.getTracks().forEach((t) => t.stop())
      const chunks: Blob[] = []
      const r = new MediaRecorder(mic, { audioBitsPerSecond: 32_000 })
      recorder.current = r
      r.ondataavailable = (e) => chunks.push(e.data)
      r.onstop = async () => {
        mic.getTracks().forEach((t) => t.stop())
        if (cancelled.current) return
        setState('reading')
        const form = new FormData()
        form.append('sessionId', sessionId)
        form.append('audio', new Blob(chunks, { type: r.mimeType || 'audio/webm' }), 'voice')
        try { onText((await api.post<{ text: string }>('/ai/transcribe', form)).text) } catch (e) { onError((e as Error).message) }
        if (!cancelled.current) setState('idle')
      }
      r.start()
      setLeft(MAX_SECONDS)
      setState('recording')
    } catch { onError('The microphone is blocked. Allow it in your browser, or type instead.') }
  }
  return <Button disabled={state === 'reading'} aria-pressed={state === 'recording'} onClick={() => (state === 'recording' ? recorder.current?.stop() : void start())}>{state === 'idle' ? 'Record voice note' : state === 'recording' ? `■ Stop, ${left}s left` : 'Listening back…'}</Button>
}

export function BriefBuilder({ onDone }: { onDone: () => void }) {
  const { setBrief, setService, setTier, setLocations } = useExport()
  const suggest = useIntent((s) => s.suggest)
  const [idea, setIdea] = useState('')
  const [answers, setAnswers] = useState<{ question: string; answer: string }[]>([])
  const [reply, setReply] = useState('')
  const [question, setQuestion] = useState<Question | null>(null)
  const [fields, setFields] = useState<Record<string, string | string[]>>({})
  const [result, setResult] = useState<Result | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const running = useRef<AbortController | null>(null)
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => { if (question || result) panel.current?.focus({ preventScroll: true }) }, [question, result])

  const run = async (given: typeof answers) => {
    running.current?.abort()
    const controller = (running.current = new AbortController())
    setError(''); setQuestion(null); setStatus('Reading your idea')
    if (!given.length) { track('brief_started'); setFields({}); setResult(null) }
    try {
      await stream('/ai/brief', { text: idea, answers: given, sessionId }, (event, data) => {
        if (event === 'status') setStatus(data.text)
        if (event === 'field') setFields((f) => ({ ...f, [data.key]: data.value }))
        if (event === 'question') setQuestion(data)
        if (event === 'error') setError(data.message)
        if (event === 'brief') { setResult(data); track('brief_completed'); suggest(readIntent(`${idea} ${data.brief.deliverables.join(' ')}`)) }
      }, controller.signal)
    } catch (e) { if ((e as Error).name !== 'AbortError') setError((e as Error).message) }
    if (!controller.signal.aborted) setStatus('')
  }
  const answer = (text: string) => { const next = [...answers, { question: question!.question, answer: text.trim() || 'Not sure' }]; setAnswers(next); setReply(''); void run(next) }
  const send = () => {
    const r = result!
    setBrief(r.brief); setLocations(r.locationCount)
    if (r.serviceSlug) setService(r.serviceSlug)
    if (r.package) setTier(r.package.tier)
    onDone()
  }
  const shown = Object.entries(fields).filter(([k]) => LABEL[k])
  return (
    <div>
      {!result && !question && (
        <form onSubmit={(e) => { e.preventDefault(); setAnswers([]); void run([]) }}>
          <label htmlFor="bb-idea" className="block text-lg leading-6 font-semibold">What do you want to make?</label>
          <p className="mt-1 mb-3 text-muted">Write or speak in English, Urdu or Roman Urdu.</p>
          <textarea id="bb-idea" rows={4} minLength={5} maxLength={3000} required value={idea} onChange={(e) => setIdea(e.target.value)} placeholder="Humein apne naye perfume ki launch film chahiye, sath mein Instagram reels bhi" className={inputClass} />
          <div className="mt-3 flex flex-wrap gap-2"><Button type="submit" variant="solid" disabled={Boolean(status) || idea.trim().length < 5}>{status ? `${status}…` : 'Build my brief'}</Button>{!status && <VoiceButton onText={(t) => setIdea((v) => `${v} ${t}`.trim())} onError={setError} />}</div>
        </form>
      )}
      {question && (
        <div ref={panel} tabIndex={-1} className="outline-none">
          <p className="meta text-muted">QUESTION {question.number} OF UP TO {question.of}</p><p className="mt-1 text-lg leading-6 font-semibold">{question.question}</p>
          <div className="mt-3 flex flex-wrap gap-2">{question.suggestions.map((s) => <button key={s} type="button" onClick={() => answer(s)} className="min-h-10 border border-muted/60 px-3 hover:bg-paper hover:text-ink">{s}</button>)}</div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); answer(reply) }}><input aria-label="Your answer" maxLength={600} value={reply} onChange={(e) => setReply(e.target.value)} className={inputClass} /><Button type="submit" variant="solid">{reply.trim() ? 'Next' : 'Skip'}</Button></form>
        </div>
      )}
      <p role="status" className="sr-only">{status}</p>
      {status && answers.length > 0 && <p aria-hidden className="meta text-muted">{status}…</p>}
      {error && <p role="alert" className="mt-4 border border-bad/60 p-3">{error}</p>}
      {shown.length > 0 && !(!result && !question && !status) && (
        <div ref={result ? panel : undefined} tabIndex={-1} className="mt-6 outline-none">
          <dl className="border-b border-line">{shown.map(([k, v]) => <div key={k} className="grid gap-1 border-t border-line py-2 sm:grid-cols-[8rem_1fr]"><dt className="meta self-center text-muted">{LABEL[k]}</dt><dd>{Array.isArray(v) ? v.join(', ') : v}</dd></div>)}</dl>
          {result && (
            <>
              {result.package && <p className="mt-4"><b>{result.package.name}</b> looks like the right package. It starts at {pkr(result.package.startingPricePKR)}{result.package.isPlaceholderPricing && ', an indicative price'}. Sadiq confirms the exact quote.</p>}
              <div className="mt-4 flex flex-wrap gap-2"><Button variant="solid" onClick={send}>Send to SBN</Button><Button variant="ghost" onClick={() => { setResult(null); setFields({}); setAnswers([]) }}>Start again</Button></div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
