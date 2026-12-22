import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { buttonClass } from '@/components/ui/Button'
import { Brackets } from '@/components/work/Frame'
import { Seo } from './Seo'

export function Slate({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <div className="relative w-full max-w-4xl p-8 sm:p-16">
        <Brackets />
        <p className="meta text-muted">SBN VISUALS</p>
        <h1 className="display mt-6 text-[clamp(3rem,11vw,8rem)]">{title}</h1>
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
      <Slate title="Scene not found — take 2" action={<Link to="/" className={buttonClass('primary')}>► Retake</Link>} />
    </>
  )
}
