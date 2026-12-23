import { useState } from 'react'
import { Link } from 'react-router'
import { buttonClass } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { goToClip, useSequence } from '@/lib/sequence'

const LINKS: [id: string, label: string][] = [['work', 'Work'], ['reels', 'Reels'], ['gallery', 'Gallery'], ['services', 'Services'], ['studio', 'Studio']]

export const whatsappLink = (number: string, about = '') => `https://wa.me/${number}?text=${encodeURIComponent(`Salam, SBN Visuals. I want to book a shoot${about && ` for ${about}`}`)}`

/** Links across the top; on phones they open as a full-screen menu. */
export function Nav() {
  const { clips, active } = useSequence()
  const { data: settings } = useSettings()
  const [open, setOpen] = useState(false)
  const links = LINKS.filter(([id]) => clips.includes(id))
  const go = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); setOpen(false); setTimeout(() => goToClip(id), open ? 60 : 0) }
  const here = (id: string) => (active === id ? 'location' : undefined)
  const logo = <Link to="/" onClick={go('hero')} className="display flex min-h-12 items-center text-[1.75rem]">SBN Visuals</Link>
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-6 bg-linear-to-b from-ink via-ink/75 to-transparent px-4 pt-3 pb-8 sm:px-6 lg:px-8 [&>*]:pointer-events-auto">
      {logo}
      <div className="flex items-center gap-8">
        <nav aria-label="Main" className="hidden gap-7 md:flex">
          {links.map(([id, label]) => <a key={id} href={`#${id}`} onClick={go(id)} aria-current={here(id)} className="link flex min-h-11 items-center">{label}</a>)}
        </nav>
        <Link to="/portal" className="link hidden min-h-11 items-center lg:flex">Client login</Link>
        {/* The form itself is on screen by then. */}
        <a href="#export" onClick={go('export')} className={buttonClass('primary', `max-md:hidden ${active === 'export' ? 'invisible' : ''}`)}>Book a shoot</a>
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={buttonClass('primary', 'md:hidden')}>Menu</button>
      </div>
      {open && (
        <Dialog label="Menu" onClose={() => setOpen(false)} className="full h-dvh w-screen !bg-ink">
          <div className="flex min-h-dvh flex-col px-4 pt-3 pb-6 sm:px-6">
            <div className="flex items-center justify-between">{logo}<button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="grid size-12 place-items-center bg-safelight text-xl text-night">✕</button></div>
            <nav aria-label="Menu" className="mt-12 grid justify-items-start gap-1">
              {links.map(([id, label]) => <a key={id} href={`#${id}`} onClick={go(id)} aria-current={here(id)} className="display bracket flex min-h-14 items-center text-5xl aria-[current]:text-safelight">{label}</a>)}
            </nav>
            <div className="mt-auto pt-12">
              <p className="display mb-4 text-3xl text-safelight">Connect:</p>
              <a href="#export" onClick={go('export')} className={buttonClass('primary', 'w-full')}>Book a shoot</a>
              <Link to="/portal" className={buttonClass('outline', 'mt-2 w-full')}>Client login</Link>
              {settings && (
                <div className="mt-5 flex flex-wrap gap-x-6 border-t border-dashed border-line pt-3">
                  <a href={whatsappLink(settings.whatsapp)} target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click')} className="link flex min-h-11 items-center">WhatsApp</a>
                  <a href={`tel:+${settings.whatsapp}`} className="link flex min-h-11 items-center">Call</a>
                  {settings.socials.map((s) => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="link flex min-h-11 items-center">{s.platform}</a>)}
                </div>
              )}
            </div>
          </div>
        </Dialog>
      )}
    </header>
  )
}
