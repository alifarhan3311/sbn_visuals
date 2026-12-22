import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { api, query } from '@/lib/api'
import type { Page } from '@/types/admin'
import { fieldErrors, FormFields, inputClass, toPayload, type FieldSpec } from './Form'
import { Confirm, Drawer, Empty, Failed, Loading, PageHead, Table, toast, toastError, type Column } from './ui'

type Row = { _id: string } & Record<string, any>
export interface Resource {
  path: string
  title: string
  singular: string
  columns: Column<any>[]
  fields: FieldSpec[]
  empty: Record<string, any>
  name: (row: any) => string
  filters?: { key: string; label: string; options: readonly (readonly [string, string])[] }[]
  reorder?: boolean
  wide?: boolean
  /** Extra buttons in the editor. */
  actions?: (row: any, helpers: { refresh: () => void; close: () => void; patchValues: (v: Record<string, any>) => void; values: Record<string, any> }) => ReactNode
  /** Shown above the form. */
  header?: (row: any) => ReactNode
  /** Turns a refused save into an "are you sure" retry. */
  override?: { code: string; field: string; label: string }
}

/** Search, filter, create, edit, reorder, delete and restore for any collection. */
export function ResourcePage({ resource: r }: { resource: Resource }) {
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const [deleted, setDeleted] = useState(false)
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Row | 'new' | null>(null)
  const key = ['admin', r.path]
  const list = useQuery({
    queryKey: [...key, q, filters, deleted, page], placeholderData: (p) => p,
    queryFn: () => api.get<Page<Row>>(`/admin/${r.path}${query({ q, ...filters, deleted: deleted || undefined, page, limit: r.reorder ? 200 : 50 })}`),
  })
  const refresh = () => { void client.invalidateQueries({ queryKey: key }); void client.invalidateQueries({ queryKey: ['admin', 'ref'] }); void client.invalidateQueries({ queryKey: ['public'] }) }

  const openId = params.get('open')
  useEffect(() => {
    if (!openId) return
    api.get<Row>(`/admin/${r.path}/${openId}`).then(setEditing, toastError).finally(() => setParams((p) => { p.delete('open'); return p }, { replace: true }))
  }, [openId, r.path, setParams])
  useEffect(() => {
    const create = () => setEditing('new')
    window.addEventListener('admin:new', create)
    return () => window.removeEventListener('admin:new', create)
  }, [])

  const reorder = useMutation({ mutationFn: (ids: string[]) => api.post(`/admin/${r.path}/reorder`, { ids }), onSuccess: refresh, onError: toastError })
  const restore = useMutation({ mutationFn: (rowId: string) => api.post(`/admin/${r.path}/${rowId}/restore`), onSuccess: () => { toast('Restored'); refresh() }, onError: toastError })
  const plain = !q && !Object.values(filters).some(Boolean) && !deleted
  const columns: Column<Row>[] = deleted ? [...r.columns.slice(0, 2), { label: '', render: (row) => <Button onClick={() => restore.mutate(row._id)}>Restore</Button> }] : r.columns

  return (
    <>
      <PageHead title={r.title}>
        <input type="search" data-search aria-label={`Search ${r.title.toLowerCase()}`} placeholder="Search  /" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} className={`${inputClass} w-48!`} />
        {r.filters?.map((f) => <select key={f.key} aria-label={f.label} value={filters[f.key] ?? ''} onChange={(e) => { setFilters({ ...filters, [f.key]: e.target.value }); setPage(1) }} className={`${inputClass} w-auto!`}><option value="">{f.label}: all</option>{f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>)}
        <Button aria-pressed={deleted} variant={deleted ? 'solid' : 'ghost'} onClick={() => { setDeleted(!deleted); setPage(1) }}>Deleted</Button>
        <Button variant="primary" onClick={() => setEditing('new')}>New {r.singular}</Button>
      </PageHead>
      {list.isPending && <Loading />}
      {list.isError && <Failed error={list.error} retry={() => void list.refetch()} />}
      {list.data && (list.data.items.length
        ? <Table label={r.title} rows={list.data.items} columns={columns} onOpen={deleted ? undefined : setEditing} onReorder={r.reorder && plain ? (ids) => reorder.mutate(ids) : undefined} />
        : <Empty>{deleted ? 'Nothing has been deleted.' : plain ? `No ${r.title.toLowerCase()} yet. Press n to add one.` : 'Nothing matches.'}</Empty>)}
      {list.data && list.data.pages > 1 && <div className="mt-4 flex items-center gap-3"><Button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="meta">{page} / {list.data.pages}</span><Button disabled={page >= list.data.pages} onClick={() => setPage(page + 1)}>Next</Button></div>}
      {editing && <Editor key={editing === 'new' ? 'new' : editing._id} resource={r} row={editing === 'new' ? null : editing} onClose={() => setEditing(null)} refresh={refresh} onSaved={setEditing} />}
    </>
  )
}

export function Editor({ resource: r, row, onClose, refresh, onSaved }: { resource: Resource; row: Row | null; onClose: () => void; refresh: () => void; onSaved?: (row: Row) => void }) {
  const [values, setValues] = useState<Record<string, any>>(row ?? r.empty)
  const [deleting, setDeleting] = useState(false)
  const dirty = values !== (row ?? r.empty)
  const save = useMutation({
    mutationFn: (extra: Record<string, unknown> = {}) => {
      const payload = { ...toPayload(values, r.fields), ...extra }
      return row ? api.patch<Row>(`/admin/${r.path}/${row._id}`, payload) : api.post<Row>(`/admin/${r.path}`, payload)
    },
    onSuccess: (saved) => { toast('Saved'); refresh(); if (row) onClose(); else if (r.actions && onSaved) onSaved(saved); else onClose() },
  })
  const remove = useMutation({ mutationFn: () => api.delete(`/admin/${r.path}/${row!._id}`), onSuccess: () => { toast('Deleted. You can restore it from the Deleted list'); refresh(); onClose() }, onError: toastError })
  const errors = fieldErrors(save.error)
  const code = (save.error as { code?: string } | null)?.code
  const close = () => { if (!dirty || save.isPending) onClose(); else setLeaving(true) }
  const [leaving, setLeaving] = useState(false)
  return (
    <Drawer title={row ? r.name(row) : `New ${r.singular}`} wide={r.wide} onClose={close}
      footer={leaving ? <><p className="mr-auto">Leave without saving?</p><Button onClick={() => setLeaving(false)}>Keep editing</Button><Button variant="danger" onClick={onClose}>Discard changes</Button></> : (
        <>
          <Button variant="primary" disabled={save.isPending} onClick={() => save.mutate({})}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          {row && r.actions?.(row, { refresh, close: onClose, values, patchValues: (v) => setValues((old) => ({ ...old, ...v })) })}
          {row && <Button variant="danger" className="ml-auto" onClick={() => setDeleting(true)}>Delete</Button>}
        </>
      )}>
      {row && r.header?.(row)}
      {save.isError && (
        <div role="alert" className="mb-4 border border-bad/60 p-3">
          <p>{save.error.message}</p>
          {r.override && code === r.override.code && <Button className="mt-2" onClick={() => save.mutate({ [r.override!.field]: true })}>{r.override.label}</Button>}
        </div>
      )}
      <FormFields fields={r.fields} values={values} onChange={setValues} errors={errors} />
      {deleting && row && <Confirm title={`Delete ${r.name(row)}?`} body="It moves to the Deleted list, where you can restore it." onConfirm={() => remove.mutate()} onClose={() => setDeleting(false)} />}
    </Drawer>
  )
}
