import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router'
import { Field } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { useCopy } from '@/hooks/useCopy'
import { api, ApiError } from '@/lib/api'
import { ResourcePage } from './ResourcePage'
import * as r from './resources'
import { AdminProvider, useAdminSession, useRefreshAdmin, type Me } from './session'
import { Empty, Loading, PageHead, Toaster } from './ui'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const Leads = lazy(() => import('./pages/Leads'))
const FollowUps = lazy(() => import('./pages/FollowUps'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Delivery = lazy(() => import('./pages/Delivery'))
const Review = lazy(() => import('./pages/Review'))
const MediaPage = lazy(() => import('./pages/Media'))
const Homepage = lazy(() => import('./pages/Homepage'))
const Analytics = lazy(() => import('./pages/Analytics'))
const Settings = lazy(() => import('./pages/Settings'))
const Users = lazy(() => import('./pages/Users'))
const Account = lazy(() => import('./pages/Account'))
const Audit = lazy(() => import('./pages/Logs').then((m) => ({ default: m.Audit })))
const MailLog = lazy(() => import('./pages/Logs').then((m) => ({ default: m.MailLog })))
const AiUsage = lazy(() => import('./pages/Logs').then((m) => ({ default: m.AiUsage })))

const NAV: { title: string; owner?: boolean; items: [string, string][] }[] = [
  { title: 'Work', items: [['', 'Dashboard'], ['leads', 'Leads'], ['follow-ups', 'Follow-ups'], ['calendar', 'Calendar'], ['clients', 'Clients'], ['delivery', 'Delivery'], ['review', 'Review inbox'], ['invoices', 'Invoices']] },
  { title: 'Site', items: [['homepage', 'Hero and gallery'], ['projects', 'Projects'], ['media', 'Media'], ['services', 'Services'], ['packages', 'Packages'], ['gear', 'Gear'], ['faqs', 'FAQs'], ['testimonials', 'Testimonials'], ['logos', 'Client logos'], ['analytics', 'Analytics']] },
  { title: 'Owner', owner: true, items: [['settings', 'Settings'], ['users', 'Users'], ['ai-usage', 'AI usage'], ['mail', 'Mail log'], ['audit', 'Audit log']] },
]
const RESOURCES = { clients: r.clients, delivery: r.clientProjects, invoices: r.invoices, projects: r.projects, services: r.services, packages: r.packages, gear: r.gear, faqs: r.faqs, testimonials: r.testimonials, logos: r.logos }

export default function AdminApp() {
  const { data: me, isPending, error, refetch } = useAdminSession()
  useEffect(() => {
    const tag = Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' })
    document.head.append(tag)
    return () => tag.remove()
  }, [])
  return (
    <>
      {isPending ? <main className="p-8"><Loading /></main> : error ? <main className="p-8"><p role="alert" className="mb-4">{error.message}</p><Button onClick={() => void refetch()}>Try again</Button></main> : me ? <AdminProvider value={me}><Shell me={me} /></AdminProvider> : <SignedOut />}
      <Toaster />
    </>
  )
}

function Shell({ me }: { me: Me }) {
  const { pathname } = useLocation()
  const client = useQueryClient()
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, dialog')) return
      if (e.key === '/') { const search = document.querySelector<HTMLInputElement>('[data-search]'); if (search) { e.preventDefault(); search.focus() } }
      if (e.key === 'n') { e.preventDefault(); window.dispatchEvent(new Event('admin:new')) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const logout = useMutation({ mutationFn: () => api.post('/auth/logout'), onSettled: () => { client.clear() } })
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[200px_1fr]">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-100 focus:bg-paper focus:p-3 focus:text-ink">Skip to content</a>
      <aside className="z-30 border-line bg-panel max-lg:sticky max-lg:top-0 max-lg:border-b lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:border-r">
        <div className="flex h-12 shrink-0 items-center justify-between px-4"><Link to="/admin" className="display text-2xl">SBN <span className="text-muted">admin</span></Link><button type="button" aria-expanded={menu} onClick={() => setMenu(!menu)} className="h-11 px-2 lg:hidden">{menu ? 'Close' : 'Menu'}</button></div>
        <nav aria-label="Admin" className={`${menu ? 'block max-h-[calc(100dvh-48px)]' : 'hidden'} min-h-0 flex-1 overflow-y-auto pb-4 lg:block`}>
          {NAV.filter((g) => !g.owner || me.role === 'owner').map((g) => (
            <div key={g.title} className="pt-4"><p className="px-4 pb-1 text-sm text-muted">{g.title}</p>
              {g.items.map(([to, label]) => <NavLink key={to} to={`/admin/${to}`} end={!to} className={({ isActive }) => `flex min-h-8 items-center px-4 max-lg:min-h-11 ${isActive ? 'bg-line font-semibold' : 'text-paper/80 hover:bg-line/50'}`}>{label}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className={`${menu ? 'flex' : 'hidden'} items-center justify-between border-t border-line px-4 py-2 lg:flex`}><Link to="/admin/account" className="truncate hover:underline">{me.name}</Link><button type="button" onClick={() => logout.mutate()} className="h-9 text-sm text-muted hover:text-paper">Sign out</button></div>
      </aside>
      <main id="main" className="min-w-0 p-4 lg:p-6">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="leads" element={<Leads />} />
            <Route path="follow-ups" element={<FollowUps />} />
            <Route path="calendar" element={<Calendar />} />
            <Route path="delivery/:id" element={<Delivery />} />
            <Route path="review" element={<Review />} />
            <Route path="homepage" element={<Homepage />} />
            <Route path="media" element={<MediaPage />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="account" element={<Account />} />
            {Object.entries(RESOURCES).map(([path, resource]) => <Route key={path} path={path} element={<ResourcePage key={path} resource={resource} />} />)}
            {me.role === 'owner' && <><Route path="settings" element={<Settings />} /><Route path="users" element={<Users />} /><Route path="ai-usage" element={<AiUsage />} /><Route path="mail" element={<MailLog />} /><Route path="audit" element={<Audit />} /></>}
            <Route path="*" element={<><PageHead title="Not found" /><Empty>This page does not exist, or your role cannot open it.</Empty></>} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}

/** A new site has no owner yet, so the first visit makes one. */
function SignedOut() {
  const setup = useQuery({ queryKey: ['auth', 'setup'], queryFn: () => api.get<{ open: boolean }>('/auth/setup'), staleTime: Infinity, retry: false })
  if (setup.isPending) return <main className="p-8"><Loading /></main>
  return setup.data?.open ? <Setup /> : <Login />
}

function Setup() {
  const client = useQueryClient()
  const { copied, copy } = useCopy()
  const [form, setForm] = useState({ code: '', name: '', email: '', password: '', demoClient: true })
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value })
  useEffect(() => { document.title = 'Set up | SBN admin' }, [])
  const create = useMutation({ mutationFn: () => api.post<{ clientLink?: string }>('/auth/setup', form) })
  const box = 'ticks grid w-full max-w-md gap-4 bg-panel p-8 sm:p-10'
  const link = create.data?.clientLink
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      {create.isSuccess
        ? (
          <div className={box} role="status">
            <h1 className="display text-4xl">Your account is ready</h1>
            {link && <><p>The demo client signs in with this link. It works once, within 7 days. Open it in a private window to stay signed in here.</p><input readOnly aria-label="Demo client sign-in link" value={link} onFocus={(e) => e.target.select()} className="min-h-11 w-full border border-line bg-ink px-3 font-mono text-[14px]" /><Button onClick={() => void copy(link)}>{copied ? 'Copied' : 'Copy client link'}</Button></>}
            <Button variant="primary" onClick={() => client.setQueryData(['auth', 'setup'], { open: false })}>Go to sign in</Button>
          </div>
        )
        : (
          <form className={box} onSubmit={(e) => { e.preventDefault(); create.mutate() }}>
            <h1 className="display text-4xl">Create the owner account</h1>
            <Field label="Setup code" hint="SETUP_CODE on the server">{(p) => <input {...p} type="password" required autoComplete="off" value={form.code} onChange={set('code')} />}</Field>
            <Field label="Your name">{(p) => <input {...p} required autoComplete="name" value={form.name} onChange={set('name')} />}</Field>
            <Field label="Email">{(p) => <input {...p} type="email" required autoComplete="username" value={form.email} onChange={set('email')} />}</Field>
            <Field label="Password" hint="10 characters or more">{(p) => <input {...p} type="password" required minLength={10} autoComplete="new-password" value={form.password} onChange={set('password')} />}</Field>
            <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={form.demoClient} onChange={(e) => setForm({ ...form, demoClient: e.target.checked })} className="size-5" />Add a demo client too</label>
            {create.isError && <p role="alert" className="text-bad">{(create.error as ApiError).message}</p>}
            <Button type="submit" variant="primary" disabled={create.isPending}>{create.isPending ? 'Creating…' : 'Create account'}</Button>
          </form>
        )}
    </main>
  )
}

function Login() {
  const refresh = useRefreshAdmin()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [needsCode, setNeedsCode] = useState(false)
  useEffect(() => { document.title = 'Sign in | SBN admin' }, [])
  const login = useMutation({
    mutationFn: () => api.post<{ twoFactorRequired?: boolean }>('/auth/login', { email, password, ...(needsCode && { code }) }),
    onSuccess: (d) => { if (d.twoFactorRequired) setNeedsCode(true); else refresh() },
    onError: () => setCode(''),
  })
  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <form className="ticks grid w-full max-w-md gap-4 bg-panel p-8 sm:p-10" onSubmit={(e) => { e.preventDefault(); login.mutate() }}>
        <h1 className="display text-4xl">SBN admin</h1>
        {needsCode
          ? <Field label="Code from your authenticator app">{(p) => <input {...p} autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}</Field>
          : <><Field label="Email">{(p) => <input {...p} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field><Field label="Password">{(p) => <input {...p} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}</Field></>}
        {login.isError && <p role="alert" className="text-bad">{(login.error as ApiError).message}</p>}
        <Button type="submit" variant="primary" disabled={login.isPending || (needsCode && code.length !== 6)}>{login.isPending ? 'Signing in…' : 'Sign in'}</Button>
        <Link to="/" className="justify-self-center text-muted underline underline-offset-4 hover:text-paper">Back to the website</Link>
        {needsCode && <Button variant="ghost" onClick={() => { setNeedsCode(false); login.reset() }}>Back</Button>}
      </form>
    </main>
  )
}
