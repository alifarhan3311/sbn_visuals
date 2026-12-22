import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { fieldErrors, FormFields } from '../Form'
import { Drawer, Failed, Loading, PageHead, Panel, toast, toastError } from '../ui'
import { useAdmin } from '../session'

interface User { _id: string; name: string; email: string; role: 'owner' | 'editor'; isActive: boolean; twoFactorEnabled: boolean; lastLoginAt?: string; sessions: { id: string; ip?: string; userAgent?: string; lastSeenAt: string }[] }
const device = (ua = '') => `${/Edg/.test(ua) ? 'Edge' : /Firefox/.test(ua) ? 'Firefox' : /Chrome/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : 'Browser'} on ${/iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Linux'}`

export default function Users() {
  const me = useAdmin()
  const client = useQueryClient()
  const [adding, setAdding] = useState(false)
  const { data, error } = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<User[]>('/admin/users') })
  const refresh = () => void client.invalidateQueries({ queryKey: ['admin', 'users'] })
  const patch = useMutation({ mutationFn: ({ id, ...body }: { id: string } & Partial<User>) => api.patch(`/admin/users/${id}`, body), onSuccess: () => { toast('Saved'); refresh() }, onError: toastError })
  const end = useMutation({ mutationFn: ({ user, session }: { user: string; session: string }) => api.delete(`/admin/users/${user}/sessions/${session}`), onSuccess: () => { toast('Signed out'); refresh() }, onError: toastError })
  return (
    <>
      <PageHead title="Users"><Button variant="primary" onClick={() => setAdding(true)}>Add user</Button></PageHead>
      {error && <Failed error={error} />}{!data && !error && <Loading />}
      <div className="grid max-w-4xl gap-4">{data?.map((u) => (
        <Panel key={u._id} title={`${u.name}${u._id === me.id ? ' (you)' : ''}`} actions={u._id !== me.id && <><Button variant="ghost" onClick={() => patch.mutate({ id: u._id, role: u.role === 'owner' ? 'editor' : 'owner' })}>Make {u.role === 'owner' ? 'editor' : 'owner'}</Button><Button variant={u.isActive ? 'danger' : 'outline'} onClick={() => patch.mutate({ id: u._id, isActive: !u.isActive })}>{u.isActive ? 'Turn off access' : 'Turn on access'}</Button></>}>
          <p>{u.email} <span className="text-muted">· {u.role} · two-step sign-in {u.twoFactorEnabled ? 'on' : 'off'}{!u.isActive && ' · no access'} · last sign-in {dateTime(u.lastLoginAt)}</span></p>
          <ul className="mt-2">{u.sessions.map((s) => <li key={s.id} className="flex items-center justify-between border-t border-line py-1"><span>{device(s.userAgent)} <span className="meta text-muted">{s.ip} · {dateTime(s.lastSeenAt)}</span></span>{s.id === me.sessionId ? <span className="meta px-4 text-scope">this device</span> : <Button variant="ghost" onClick={() => end.mutate({ user: u._id, session: s.id })}>Sign out</Button>}</li>)}</ul>
        </Panel>
      ))}</div>
      {adding && <Add onClose={() => setAdding(false)} refresh={refresh} />}
    </>
  )
}

function Add({ onClose, refresh }: { onClose: () => void; refresh: () => void }) {
  const [values, setValues] = useState<Record<string, any>>({ name: '', email: '', role: 'editor', password: '' })
  const save = useMutation({ mutationFn: () => api.post('/admin/users', values), onSuccess: () => { toast('User added'); refresh(); onClose() } })
  return (
    <Drawer title="Add user" onClose={onClose} footer={<Button variant="primary" disabled={save.isPending} onClick={() => save.mutate()}>Add user</Button>}>
      {save.isError && <p role="alert" className="mb-4 border border-bad/60 p-3">{save.error.message}</p>}
      <FormFields values={values} onChange={setValues} errors={fieldErrors(save.error)} fields={[{ key: 'name', label: 'Name', type: 'text' }, { key: 'email', label: 'Email', type: 'email' }, { key: 'role', label: 'Role', type: 'select', options: [['editor', 'Editor'], ['owner', 'Owner']] }, { key: 'password', label: 'First password', hint: 'they change it after', type: 'text' }]} />
      <p className="mt-4 text-muted">Editors run projects, leads and delivery. Only owners see users, settings, logs and AI costs.</p>
    </Drawer>
  )
}
