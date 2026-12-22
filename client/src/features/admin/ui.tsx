import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/Button'
import { CloseButton, Dialog } from '@/components/ui/Dialog'
import { inputClass } from '@/components/forms/Field'

export { Failed, Loading, toast, toastError, Toaster } from '@/components/ui/feedback'

export function PageHead({ title, children }: { title: string; children?: ReactNode }) {
  useEffect(() => { document.title = `${title} | SBN admin` }, [title])
  return <header className="mb-4 flex flex-wrap items-center gap-3"><h1 className="mr-auto text-2xl leading-8 font-bold tracking-tight">{title}</h1>{children}</header>
}

const TONE: Record<string, string> = {
  published: 'text-scope', approved: 'text-scope', paid: 'text-scope', won: 'text-scope', confirmed: 'text-scope', complete: 'text-scope', completed: 'text-scope', sent: 'text-paper', resolved: 'text-muted',
  'in-review': 'text-warn', tentative: 'text-warn', new: 'text-warn', partial: 'text-warn', open: 'text-warn', 'changes-requested': 'text-warn', lost: 'text-bad', void: 'text-muted', cancelled: 'text-muted', failed: 'text-bad', high: 'text-bad', medium: 'text-warn',
}
export const Status = ({ value }: { value: string }) => <span className={`meta inline-flex items-center gap-2 whitespace-nowrap ${TONE[value] ?? 'text-muted'}`}><span aria-hidden className="size-1.5 bg-current" />{value.replace(/-/g, ' ')}</span>

export const Panel = ({ title, actions, children, className = '' }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`border border-line bg-panel ${className}`}>
    {(title || actions) && <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-1"><h2 className="font-semibold">{title}</h2><div className="flex gap-1">{actions}</div></header>}
    <div className="p-4">{children}</div>
  </section>
)
export const Empty = ({ children }: { children: ReactNode }) => <p className="py-8 text-center text-muted">{children}</p>

/** Side panel for editing a record. */
export function Drawer({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <Dialog label={title} onClose={onClose} className={`mr-0 h-dvh border-l border-line ${wide ? 'w-[min(960px,100vw)]' : 'w-[min(640px,100vw)]'}`}>
      <div className="flex min-h-full flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-panel pl-4 sm:pl-6"><h2 className="truncate py-3 text-lg font-bold">{title}</h2><CloseButton onClose={onClose} /></header>
        <div className="flex-1 p-4 sm:p-6">{children}</div>
        {footer && <footer className="sticky bottom-0 z-10 flex flex-wrap items-center gap-2 border-t border-line bg-panel px-4 py-3 sm:px-6">{footer}</footer>}
      </div>
    </Dialog>
  )
}

/** Destructive actions need the word typed out. */
export function Confirm({ title, body, word = 'DELETE', action = 'Delete', onConfirm, onClose }: { title: string; body: string; word?: string; action?: string; onConfirm: () => void; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  return (
    <Dialog label={title} onClose={onClose} className="w-[min(440px,94vw)] border border-line">
      <form className="p-6" onSubmit={(e) => { e.preventDefault(); if (typed === word) onConfirm() }}>
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mt-2 text-muted">{body}</p>
        <label className="meta mt-4 mb-2 block" htmlFor="confirm-word">Type {word} to confirm</label>
        <input id="confirm-word" autoFocus autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className={inputClass} />
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="danger" disabled={typed !== word}>{action}</Button></div>
      </form>
    </Dialog>
  )
}

export interface Column<T> { label: string; render: (row: T) => ReactNode; className?: string }
export function Table<T extends { _id: string }>({ rows, columns, onOpen, onReorder, label }: { rows: T[]; columns: Column<T>[]; onOpen?: (row: T) => void; onReorder?: (ids: string[]) => void; label: string }) {
  const [drag, setDrag] = useState<string | null>(null)
  const move = (rowId: string, to: number) => {
    if (!onReorder || to < 0 || to >= rows.length) return
    const ids = rows.map((r) => r._id).filter((x) => x !== rowId)
    ids.splice(to, 0, rowId)
    onReorder(ids)
  }
  return (
    <div className="max-h-[calc(100dvh-180px)] overflow-auto border border-line" tabIndex={0} role="region" aria-label={label}>
      <table className="w-full border-collapse text-left text-[15px] leading-5">
        <thead className="sticky top-0 z-10 bg-panel"><tr>{onReorder && <th className="w-16"><span className="sr-only">Order</span></th>}{columns.map((c) => <th key={c.label} scope="col" className="meta border-b border-line px-3 py-2.5 font-normal whitespace-nowrap text-muted">{c.label}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={row._id} draggable={Boolean(onReorder)} onDragStart={() => setDrag(row._id)} onDragOver={(e) => { if (drag) e.preventDefault() }} onDrop={() => { if (drag && drag !== row._id) move(drag, i); setDrag(null) }}
              onClick={(e) => { if (onOpen && !(e.target as HTMLElement).closest('button, a, input, select')) onOpen(row) }}
              className={`border-b border-line last:border-0 ${onOpen ? 'cursor-pointer hover:bg-panel' : ''} ${drag === row._id ? 'opacity-40' : ''}`}>
              {onReorder && (
                <td className="pl-2 whitespace-nowrap">
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(row._id, i - 1)} className="meta h-8 w-6 text-muted hover:text-paper disabled:opacity-20">▲</button>
                  <button type="button" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(row._id, i + 1)} className="meta h-8 w-6 text-muted hover:text-paper disabled:opacity-20">▼</button>
                </td>
              )}
              {columns.map((c, n) => <td key={c.label} className={`px-3 py-2 align-middle ${c.className ?? ''}`}>{n === 0 && onOpen ? <button type="button" onClick={() => onOpen(row)} className="min-h-8 text-left font-semibold">{c.render(row)}</button> : c.render(row)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** One-series bars: label, thin bar, value. The value is always printed, so nothing depends on hover. */
export function Bars({ rows }: { rows: { label: string; count: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.count))
  if (!rows.length) return <Empty>Nothing recorded yet.</Empty>
  return (
    <ul className="grid gap-3">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[9rem_1fr_3rem] items-center gap-3">
          <span className="truncate" title={r.label}>{r.label}</span>
          <span aria-hidden className="h-2 bg-line"><span className="block h-full rounded-r-[4px] bg-scope" style={{ width: `${(r.count / max) * 100}%` }} /></span>
          <span className="meta text-right">{r.count}</span>
        </li>
      ))}
    </ul>
  )
}
