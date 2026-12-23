import { useQuery } from '@tanstack/react-query'
import { Link, useParams } from 'react-router'
import { buttonClass } from '@/components/ui/Button'
import { api } from '@/lib/api'
import type { Project } from '@/types/api'
import { Seo } from './Seo'
import { Slate } from './Slate'
import { ProjectCard } from './sections/Work'

export default function MoodboardPage() {
  const { slug = '' } = useParams()
  const { data, isError } = useQuery({ queryKey: ['moodboard', slug], queryFn: () => api.get<{ items: Project[]; note?: string }>(`/public/moodboard/${encodeURIComponent(slug)}`) })
  const home = <Link to="/" className={buttonClass('solid')}>See all work</Link>
  if (isError) return <Slate title="Moodboard not found" text="The link may be incomplete. Ask for it again." action={home} />
  return (
    <main className="site min-h-svh"><div className="mx-auto max-w-[1720px] px-4 py-16 sm:px-6 lg:px-10">
      <Seo title="Moodboard | SBN Visuals" path={`/moodboard/${slug}`} noindex />
      <header className="mb-12 flex flex-wrap items-end justify-between gap-6"><h1 className="display text-[clamp(2.500rem,7vw,6rem)]">Moodboard</h1>{home}</header>
      {data?.note && <p className="mb-8 max-w-[62ch]">{data.note}</p>}
      <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">{data?.items.map((p) => <ProjectCard key={p._id} project={p} ratio="16:9" />)}</div>
    </div></main>
  )
}
