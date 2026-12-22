import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Field } from '@/components/forms/Field'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { useAdmin, useRefreshAdmin } from '../session'
import { PageHead, Panel, toast, toastError } from '../ui'

export default function Account() {
  const me = useAdmin()
  const refresh = useRefreshAdmin()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [code, setCode] = useState('')
  const password = useMutation({ mutationFn: () => api.post('/admin/account/password', { current, next }), onSuccess: () => { toast('Password changed. Other devices are signed out'); setCurrent(''); setNext('') }, onError: toastError })
  const setup = useMutation({ mutationFn: () => api.post<{ secret: string; qr: string }>('/admin/account/2fa/setup'), onError: toastError })
  const twoFactor = useMutation({ mutationFn: (enable: boolean) => api.post('/admin/account/2fa', { enable, code }), onSuccess: (_d, on) => { toast(on ? 'Two-step sign-in is on' : 'Two-step sign-in is off'); setCode(''); setup.reset(); refresh() }, onError: toastError })
  const codeField = <Field label="6-digit code">{(p) => <input {...p} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}</Field>
  return (
    <>
      <PageHead title="Your account" />
      <div className="grid max-w-3xl gap-4 md:grid-cols-2">
        <Panel title="Password"><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); password.mutate() }}><input type="email" autoComplete="username" value={me.email} readOnly hidden /><Field label="Current password">{(p) => <input {...p} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />}</Field><Field label="New password" hint="10 characters or more">{(p) => <input {...p} type="password" autoComplete="new-password" minLength={10} value={next} onChange={(e) => setNext(e.target.value)} />}</Field><Button type="submit" variant="solid" disabled={!current || next.length < 10 || password.isPending}>Change password</Button></form></Panel>
        <Panel title="Two-step sign-in">
          {me.twoFactorEnabled ? <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); twoFactor.mutate(false) }}><p><span className="text-scope">On.</span> To switch it off, enter a code from your app.</p>{codeField}<Button type="submit" variant="danger" disabled={code.length !== 6}>Switch off</Button></form>
            : setup.data ? <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); twoFactor.mutate(true) }}><p>Scan this with Google Authenticator or any similar app.</p><img src={setup.data.qr} alt="QR code for your authenticator app" width={220} height={220} /><p className="meta break-all text-muted">Or type this key: {setup.data.secret}</p>{codeField}<Button type="submit" variant="solid" disabled={code.length !== 6}>Switch on</Button></form>
              : <><p className="mb-4">Ask for a code from your phone at every sign-in. Recommended for owners.</p><Button variant="solid" onClick={() => setup.mutate()}>Set up</Button></>}
        </Panel>
      </div>
    </>
  )
}
