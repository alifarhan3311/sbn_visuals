import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { Failed, Loading } from '@/components/ui/feedback'
import { api } from '@/lib/api'
import { shortDate } from '@/lib/format'
import type { ProjectCard } from '@/types/portal'
import { StageTracker } from './parts'
import { useMe } from './PortalApp'

export default function Projects() {
  const me = useMe()
  const { data, error, refetch } = useQuery({ queryKey: ['portal', 'projects'], queryFn: () => api.get<ProjectCard[]>('/client/projects') })
  if (error) return <Failed error={error} retry={() => void refetch()} />
  if (!data) return <Loading />
  return (
    <>
      <h1 className="text-3xl leading-10 font-bold tracking-tight">Salam, {me.name.split(' ')[0]}</h1>
      {!data.length && <p className="mt-4">Your first project will appear here as soon as we set it up.</p>}
      <ul className="mt-6 grid gap-4 md:grid-cols-2">{data.map((p) => (
        <li key={p._id}><Link to={`/portal/projects/${p._id}`} className="block h-full border border-line bg-panel p-5 hover:border-muted">
          <span className="flex items-baseline justify-between gap-4"><span className="text-xl leading-7 font-bold">{p.title}</span>{p.toReview ? <span className="meta whitespace-nowrap text-warn">{p.toReview} to review</span> : null}</span>
          <span className="mt-1 mb-5 block text-muted">{p.status}</span><StageTracker stage={p.stage} /><span className="meta mt-4 block text-muted">Delivery {p.expectedDeliveryAt ? shortDate(p.expectedDeliveryAt) : 'not set yet'}</span>
        </Link></li>
      ))}</ul>
    </>
  )
}
