import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router'
import { Field } from '@/components/forms/Field'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Failed, Loading, Toaster } from '@/components/ui/feedback'
import { useSettings } from '@/hooks/useSite'
import { api, ApiError } from '@/lib/api'
import type { PortalMe } from '@/types/portal'

const Projects = lazy(() => import('./Projects'))
const Project = lazy(() => import('./Project'))
const Review = lazy(() => import('./Review'))
const Invoices = lazy(() => import('./Invoices'))

const Context = createContext<PortalMe | null>(null)
export const useMe = () => useContext(Context)!
const KEY = ['portal', 'me']

export default function PortalApp() {
  useEffect(() => {
    const tag = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' })
    document.head.append(tag)
    document.title = 'Project room | SBN Visuals'
    return () => tag.remove()
  }, [])
  return <><Routes><Route path="verify" element={<Verify />} /><Route path="*" element={<Gate />} /></Routes><Toaster /></>
}

function Gate() {
  const { data: me, error, isPending, refetch } = useQuery({
    queryKey: KEY, retry: false, staleTime: 5 * 60_000,
    queryFn: () => api.get<PortalMe>('/client/me').catch((e: ApiError) => { if (e.status === 401) return null; throw e }),
  })
  if (isPending) return <main className="p-6"><Loading /></main>
  if (error) return <main className="p-6"><Failed error={error} retry={() => void refetch()} /></main>
  return me ? <Context.Provider value={me}><Shell me={me} /></Context.Provider> : <SignIn />
}

function Shell({ me }: { me: PortalMe }) {
  const client = useQueryClient()
  const logout = useMutation({ mutationFn: () => api.post('/auth/logout', { portal: true }), onSettled: () => client.setQueryData(KEY, null) })
  const link = ({ isActive }: { isActive: boolean }) => `flex h-12 items-center px-3 ${isActive ? 'font-semibold underline decoration-2 underline-offset-8' : 'text-muted hover:text-paper'}`
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4 sm:px-6">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-100 focus:bg-paper focus:p-3 focus:text-ink">Skip to content</a>
      <header className="flex items-center justify-between border-b border-line">
        <Link to="/" className="display flex h-14 items-center text-2xl">SBN Visuals</Link>
        <nav aria-label="Project room" className="flex items-center"><NavLink to="/portal" end className={link}>Projects</NavLink><NavLink to="/portal/invoices" className={link}>Invoices</NavLink><button type="button" onClick={() => logout.mutate()} className="h-12 pl-3 text-muted hover:text-paper">Sign out</button></nav>
      </header>
      <main id="main" className="flex-1 py-6 sm:py-8">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<Projects />} />
            <Route path="projects/:id" element={<Project />} />
            <Route path="projects/:id/review/:deliverableId" element={<Review />} />
            <Route path="invoices" element={<Invoices />} />
            <Route path="*" element={<p>This page does not exist. <Link to="/portal" className="underline">See your projects</Link></p>} />
          </Routes>
        </Suspense>
      </main>
      <footer className="flex flex-wrap gap-x-6 gap-y-1 border-t border-line py-6 text-muted"><span>Need us quickly?</span><a className="underline underline-offset-4" href={`https://wa.me/${me.studio.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp</a><a className="underline underline-offset-4" href={`tel:${me.studio.phone.replace(/\s/g, '')}`}>{me.studio.phone}</a></footer>
    </div>
  )
}

const Card = ({ children }: { children: React.ReactNode }) => <main className="grid min-h-dvh place-content-center justify-items-center gap-6 p-4"><Link to="/" className="display text-3xl">SBN Visuals</Link><div className="ticks w-full max-w-md bg-panel p-8 sm:p-10">{children}</div></main>

/** The way in when the email does not arrive. */
function Help() {
  const { data } = useSettings()
  if (!data) return null
  return <p className="mt-6 border-t border-line pt-4 text-muted">No email from us? <a className="text-paper underline underline-offset-4" href={`https://wa.me/${data.whatsapp}?text=${encodeURIComponent('Salam, please send me the link to my SBN Visuals project room')}`} target="_blank" rel="noreferrer">Ask for your link on WhatsApp</a></p>
}

function SignIn() {
  const [email, setEmail] = useState('')
  const send = useMutation({ mutationFn: () => api.post('/auth/magic-link', { email }) })
  if (send.isSuccess) return <Card><h1 className="display text-4xl">Check your email</h1><p className="mt-3">If {email} belongs to a client, a sign-in link is on its way. It works once and lasts 15 minutes.</p><Button variant="ghost" className="mt-4 !px-0" onClick={() => send.reset()}>Use another email</Button><Help /></Card>
  return (
    <Card>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); send.mutate() }}>
        <h1 className="display text-4xl">Your project room</h1><p>Enter the email you gave us. We will send you a sign-in link, no password needed.</p>
        <Field label="Email" error={send.error?.message}>{(p) => <input {...p} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
        <Button type="submit" variant="primary" disabled={send.isPending}>{send.isPending ? 'Sending…' : 'Send me a link'}</Button>
      </form>
      <Help />
    </Card>
  )
}

/** The token sits after the # so it never reaches server logs. A tap is needed because mail scanners open links. */
function Verify() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const token = useRef(window.location.hash.slice(1))
  const verify = useMutation({ mutationFn: () => api.post('/auth/magic-verify', { token: token.current }), onSuccess: () => { client.removeQueries({ queryKey: ['portal'] }); navigate('/portal', { replace: true }) } })
  useEffect(() => { window.history.replaceState(null, '', window.location.pathname) }, [])
  if (verify.isError || token.current.length < 20) return <Card><h1 className="display text-4xl">This link no longer works</h1><p className="mt-3 mb-6">{verify.error?.message ?? 'The link is incomplete'}. Ask for a new one, it takes a few seconds.</p><ButtonLink variant="primary" href="/portal">Get a new link</ButtonLink></Card>
  return <Card><h1 className="display text-4xl">Welcome to your project room</h1><p className="mt-3 mb-6">Tap to sign in on this device. You stay signed in for 30 days.</p><Button variant="primary" className="w-full" disabled={verify.isPending} onClick={() => verify.mutate()}>{verify.isPending ? 'Signing in…' : 'Open my projects'}</Button></Card>
}
