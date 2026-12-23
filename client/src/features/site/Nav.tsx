import { Link } from 'react-router'
import { Icon, type IconName } from '@/components/ui/icons'
import { buttonClass } from '@/components/ui/Button'
import { useSettings } from '@/hooks/useSite'
import { track } from '@/lib/analytics'
import { goToClip, useSequence } from '@/lib/sequence'

const LINKS: [id: string, label: string, icon: IconName][] = [['work', 'Work', 'grid'], ['reels', 'Reels', 'reel'], ['gallery', 'Gallery', 'photo'], ['services', 'Prices', 'tag'], ['studio', 'About', 'grid']]

export const whatsappLink = (number: string, about = '') => `https://wa.me/${number}?text=${encodeURIComponent(`Salam, SBN Visuals. I want to book a shoot${about && ` for ${about}`}`)}`

/** Links in a bar at the top on wide screens, and as thumb-reach tabs at the bottom on phones. */
export function Nav() {
  const { clips, active } = useSequence()
  const { data: settings } = useSettings()
  const links = LINKS.filter(([id]) => clips.includes(id))
  const go = (id: string) => (e: React.MouseEvent) => { e.preventDefault(); goToClip(id) }
  const here = (id: string) => (active === id ? 'location' : undefined)
  return (
    <>
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-3 p-3 sm:p-4 lg:px-8 [&>*]:pointer-events-auto">
        <Link to="/" onClick={() => goToClip('hero')} className="display flex min-h-12 items-center rounded-full bg-night px-5 text-lg text-snow">SBN Visuals</Link>
        <nav aria-label="Main" className="hidden rounded-full bg-night p-1 text-snow md:flex">
          {links.map(([id, label]) => <a key={id} href={`#${id}`} onClick={go(id)} aria-current={here(id)} className="flex min-h-10 items-center rounded-full px-4 text-base font-semibold hover:bg-snow/15 aria-[current]:bg-snow aria-[current]:text-night">{label}</a>)}
        </nav>
        {/* The form itself is on screen by then. */}
        <a href="#export" onClick={go('export')} className={buttonClass('primary', active === 'export' ? 'invisible' : '')}>Book a shoot</a>
      </header>
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 grid h-[calc(var(--tabs-h)+env(safe-area-inset-bottom))] auto-cols-fr grid-flow-col bg-night pb-[env(safe-area-inset-bottom)] text-snow md:hidden">
        {links.filter(([id]) => id !== 'studio').map(([id, label, icon]) => (
          <a key={id} href={`#${id}`} onClick={go(id)} aria-current={here(id)} className="flex flex-col items-center justify-center gap-1 text-[13px] leading-4 font-semibold text-snow/75 aria-[current]:text-pink"><Icon name={icon} className="size-6" />{label}</a>
        ))}
        {settings && <a href={whatsappLink(settings.whatsapp)} target="_blank" rel="noreferrer" onClick={() => track('whatsapp_click')} className="flex flex-col items-center justify-center gap-1 text-[13px] leading-4 font-semibold text-snow/75"><Icon name="chat" className="size-6" />WhatsApp</a>}
      </nav>
    </>
  )
}
