import { useId, type ReactNode } from 'react'

export const inputClass =
  'w-full min-h-11 border border-muted/50 bg-ink px-3 py-2 font-mono text-[14px] leading-6 text-paper placeholder:text-muted hover:border-muted focus:border-paper focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-safelight aria-invalid:border-bad disabled:opacity-50'

/** Label, control and error, wired together for screen readers. */
export function Field({ label, hint, error, className = '', children }: {
  label: string; hint?: string; error?: string; className?: string
  children: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string | undefined; className: string }) => ReactNode
}) {
  const id = useId()
  const described = error ? `${id}-e` : undefined
  return (
    <div className={className}>
      <label htmlFor={id} className="meta mb-2 flex justify-between gap-2"><span>{label}</span>{hint && <span className="text-muted">{hint}</span>}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': described, className: inputClass })}
      {error && <p id={described} className="mt-1 text-sm leading-5 text-bad">{error}</p>}
    </div>
  )
}
