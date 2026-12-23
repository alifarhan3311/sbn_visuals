import type { ButtonHTMLAttributes, AnchorHTMLAttributes } from 'react'

const base = 'btn meta inline-flex min-h-10 items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold uppercase whitespace-nowrap transition-colors disabled:opacity-50'
const variants = {
  /** The one hot button. At most one per viewport. Ink text: paper on safelight fails contrast. */
  primary: 'btn-primary bg-safelight text-night hover:bg-paper hover:text-ink',
  solid: 'bg-paper text-ink hover:bg-muted',
  outline: 'border border-muted/60 text-paper hover:border-paper hover:bg-paper hover:text-ink',
  ghost: 'text-muted hover:text-paper',
  danger: 'border border-bad/60 text-bad hover:bg-bad hover:text-ink',
}
export type Variant = keyof typeof variants
export const buttonClass = (variant: Variant = 'outline', extra = '') => `${base} ${variants[variant]} ${extra}`

export const Button = ({ variant, className, type = 'button', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) => (
  <button type={type} className={buttonClass(variant, className)} {...props} />
)
export const ButtonLink = ({ variant, className, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) => (
  <a className={buttonClass(variant, className)} {...props} />
)
