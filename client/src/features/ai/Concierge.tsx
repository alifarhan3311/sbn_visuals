import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { DatePicker } from '@/components/forms/DatePicker'
import { inputClass } from '@/components/forms/Field'
import { Button, buttonClass } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { useAvailability, useSettings } from '@/hooks/useSite'
import { sessionId, source, track } from '@/lib/analytics'
import { api } from '@/lib/api'
import { shortDate } from '@/lib/format'
import { goToClip } from '@/lib/sequence'
import { stream } from '@/lib/stream'
import { useExport } from '../site/exportStore'

type Action = 'whatsapp' | 'brief' | 'book' | 'confirm'
interface Turn { role: 'user' | 'assistant'; content: string; action?: Action; failed?: boolean }
const STARTERS = ['What does a brand film cost?', 'Do you shoot reels?', 'Meri dates khali hain?']

export default function Concierge({ onClose }: { onClose: () => void }) {
  const [turns, setTurns] = useState<Turn[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const running = useRef<AbortController | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // On a phone this would open the keyboard over the suggestions.
    if (window.matchMedia('(pointer: fine)').matches) input.current?.focus()
    return () => running.current?.abort()
  }, [])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [turns])
  const patch = (change: (t: Turn) => Turn) => setTurns((all) => all.map((t, i) => (i === all.length - 1 ? change(t) : t)))
  const ask = async (question: string) => {
    if (!question.trim() || busy) return
    const history = [...turns.filter((t) => t.content && !t.failed).map(({ role, content }) => ({ role, content: content.slice(0, 1500) })), { role: 'user' as const, content: question.trim() }].slice(-12)
    setTurns((all) => [...all, { role: 'user', content: question.trim() }, { role: 'assistant', content: '' }])
    setText(''); setBusy(true)
    const controller = (running.current = new AbortController())
    try {
      await stream('/ai/concierge', { messages: history, sessionId }, (event, data) => {
        if (event === 'text') patch((t) => ({ ...t, content: t.content + data.text }))
        if (event === 'action') patch((t) => ({ ...t, action: data.action }))
        if (event === 'error') patch((t) => ({ ...t, content: data.message, action: 'whatsapp', failed: true }))
      }, controller.signal)
    } catch (e) { if ((e as Error).name !== 'AbortError') patch((t) => ({ ...t, content: (e as Error).message, action: 'whatsapp', failed: true })) }
    if (!controller.signal.aborted) setBusy(false)
  }
  const lastQuestion = [...turns].reverse().find((t) => t.role === 'user')?.content ?? ''
  return (
    <Dialog label="Ask SBN" onClose={onClose} className="mr-0 mb-0 h-[min(680px,100dvh)] w-[min(440px,100vw)] border border-line sm:mr-6 sm:mb-6">
      <div className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-line pl-4"><h2 className="font-bold">Ask about prices, dates or gear</h2><CloseButton onClose={onClose} /></header>
        <div className="flex-1 overflow-y-auto p-4" aria-live="polite" aria-busy={busy}>
          {!turns.length && <><p>This is an automatic assistant. It answers from our price list and FAQs, and hands you to Sadiq for the rest.</p><div className="mt-4 grid gap-2">{STARTERS.map((s) => <button key={s} type="button" onClick={() => void ask(s)} className="min-h-11 border border-line px-3 text-left hover:border-muted">{s}</button>)}</div></>}
          {turns.map((t, i) => (
            <div key={i} className={`mb-4 ${t.role === 'user' ? 'ml-10 bg-line p-3' : 'mr-6'}`}>
              <span className="sr-only">{t.role === 'user' ? 'You' : 'SBN'}: </span><p className="break-words whitespace-pre-line" dir="auto">{t.content || (busy ? '…' : '')}</p>
              {t.role === 'assistant' && t.action && !(busy && i === turns.length - 1) && <NextStep action={t.action} question={lastQuestion} onClose={onClose} />}
            </div>
          ))}
          <div ref={end} />
        </div>
        <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void ask(text) }}><input ref={input} aria-label="Your question" maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className={inputClass} /><Button type="submit" variant="solid" disabled={busy || !text.trim()}>Ask</Button></form>
      </div>
    </Dialog>
  )
}

function NextStep({ action, question, onClose }: { action: Action; question: string; onClose: () => void }) {
  const { data: settings } = useSettings()
  const { data: availability } = useAvailability()
  const setDate = useExport((s) => s.setDate)
  const [day, setDay] = useState('')
  const go = (brief: boolean) => { onClose(); goToClip('export'); if (brief) window.dispatchEvent(new Event('sbn:brief')) }
  const whatsapp = <a className={buttonClass('outline', 'mt-3')} target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click', { meta: { from: 'concierge' } })} href={`https://wa.me/${settings?.whatsapp}?text=${encodeURIComponent(`Salam, SBN Visuals. ${question}`.slice(0, 500))}`}>Continue on WhatsApp</a>
  if (action === 'whatsapp') return whatsapp
  if (action === 'brief') return <Button className="mt-3" onClick={() => go(true)}>Build a brief</Button>
  if (action === 'book') return <div className="mt-3"><label htmlFor="cg-date" className="meta mb-2 block">PICK A SHOOT DATE</label><DatePicker id="cg-date" value={day} onChange={setDay} blocked={availability?.blocked ?? []} />{day && <Button variant="solid" className="mt-2" onClick={() => { setDate(day); go(false) }}>Ask for {shortDate(day)}</Button>}</div>
  return <><LeaveQuestion question={question} />{whatsapp}</>
}

function LeaveQuestion({ question }: { question: string }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const send = useMutation({ mutationFn: () => api.post('/public/leads', { name, email, message: `Question from the website chat: ${question}`, sessionId, source }), onSuccess: () => track('form_submit', { meta: { from: 'concierge' } }) })
  if (send.isSuccess) return <p className="mt-3 text-scope">Sent. Sadiq will reply by email.</p>
  return (
    <form className="mt-3 grid gap-2 border border-line p-3" onSubmit={(e) => { e.preventDefault(); send.mutate() }}>
      <p>Leave your email and Sadiq will answer this one.</p>
      <input aria-label="Your name" placeholder="Name" required autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={inputClass} /><input aria-label="Your email" placeholder="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      {send.isError && <p role="alert" className="text-bad">{send.error.message}</p>}
      <Button type="submit" variant="solid" disabled={send.isPending}>{send.isPending ? 'Sending…' : 'Send my question'}</Button>
    </form>
  )
}
