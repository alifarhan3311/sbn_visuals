import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClass } from '@/components/ui/Button'
import { Seo } from './Seo'

export function Slate({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <main className="site grid min-h-svh place-items-center p-6">
      <div className="relative w-full max-w-4xl p-8 sm:p-16">
        <p className="font-semibold text-muted">SBN Visuals</p>
        <h1 className="display mt-6 text-[clamp(2.500rem,9vw,6.500rem)]">{title}</h1>
        {text && <p className="mt-6 max-w-[54ch] text-lg">{text}</p>}
        {action && <div className="mt-8">{action}</div>}
      </div>
    </main>
  )
}

export default function NotFound() {
  return (
    <>
      <Seo title="Scene not found | SBN Visuals" path={location.pathname} noindex />
      <Slate title="Scene not found — take 2" action={<Link to="/" className={buttonClass('primary')}>Back to the site</Link>} />
    </>
  )
}
