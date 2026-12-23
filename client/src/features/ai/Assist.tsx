import { lazy, Suspense, useEffect, useState } from 'react'
import { useSettings } from '@/hooks/useSite'

const BriefBuilder = lazy(() => import('./BriefBuilder').then((m) => ({ default: m.BriefBuilder })))
const References = lazy(() => import('./References').then((m) => ({ default: m.References })))
const Teaser = lazy(() => import('./Teaser').then((m) => ({ default: m.Teaser })))
const TABS = [['brief', 'Describe it'], ['references', 'Show references'], ['teaser', 'Get an idea']] as const
type Tab = (typeof TABS)[number][0]

/** Three optional ways into the form. Hidden when AI is off: the form alone does the job. */
export function Assist() {
  const { data } = useSettings()
  const [tab, setTab] = useState<Tab | null>('brief')
  useEffect(() => {
    const open = () => { setTab('brief'); requestAnimationFrame(() => document.getElementById('bb-idea')?.focus({ preventScroll: true })) }
    window.addEventListener('sbn:brief', open)
    return () => window.removeEventListener('sbn:brief', open)
  }, [])
  if (!data?.aiEnabled) return null
  const done = () => { setTab(null); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('input[name="name"]')?.focus()) }
  return (
    <section aria-label="Help with your idea" className="on-paper mb-4 overflow-hidden rounded-[28px]">
      <div role="group" aria-label="Start with" className="grid grid-cols-3 border-b border-line sm:flex">{TABS.map(([key, label]) => <button key={key} type="button" aria-expanded={tab === key} onClick={() => setTab(tab === key ? null : key)} className={`min-h-12 px-2 max-sm:text-sm max-sm:leading-4 sm:px-4 ${tab === key ? 'bg-paper font-semibold text-ink' : 'text-muted hover:text-paper'}`}>{label}</button>)}</div>
      {tab ? <div className="p-4 sm:p-6"><Suspense fallback={<div className="h-48" />}>{tab === 'brief' ? <BriefBuilder onDone={done} /> : tab === 'references' ? <References onDone={done} /> : <Teaser onDone={done} />}</Suspense></div> : <p className="px-4 py-3 text-muted sm:px-6">Or fill in the form yourself, below.</p>}
    </section>
  )
}
