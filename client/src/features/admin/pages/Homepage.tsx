import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { api } from '@/lib/api'
import type { Media } from '@/types/api'
import { MediaListField } from '../MediaPicker'
import { Failed, Loading, PageHead, Panel, toast } from '../ui'

type Lists = Record<'heroImages' | 'galleryWedding' | 'galleryCorporate', Media[]>

export default function Homepage() {
  const { data, error } = useQuery({ queryKey: ['admin', 'homepage'], queryFn: () => api.get<Lists>('/admin/homepage') })
  if (error) return <Failed error={error} />
  return data ? <Form initial={data} /> : <Loading />
}

const ids = (list: Media[]) => list.map((m) => m._id)

function Form({ initial }: { initial: Lists }) {
  const client = useQueryClient()
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const save = useMutation({
    mutationFn: () => api.put('/admin/homepage', { heroImages: ids(values.heroImages), galleryWedding: ids(values.galleryWedding), galleryCorporate: ids(values.galleryCorporate) }),
    onSuccess: () => { toast('Hero and gallery saved'); setSaved(values); void client.invalidateQueries({ queryKey: ['admin', 'homepage'] }); void client.invalidateQueries({ queryKey: ['public'] }) },
  })
  const set = (key: keyof Lists) => (list: Media[]) => setValues((v) => ({ ...v, [key]: list }))
  return (
    <>
      <PageHead title="Hero and gallery"><Button variant="primary" disabled={values === saved || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : values === saved ? 'Saved' : 'Save changes'}</Button></PageHead>
      {save.isError && <p role="alert" className="mb-4 border border-bad/60 p-3">{save.error.message}</p>}
      <div className="grid max-w-4xl gap-4">
        <Panel title="Hero pictures">
          <p className="mb-3 text-muted">Shown behind the headline, one after another, up to 8. Leave this empty to play the showreel there instead. Wide pictures of at least 1920 pixels look best.</p>
          <MediaListField value={values.heroImages} onChange={set('heroImages')} noun="hero pictures" max={8} />
        </Panel>
        <Panel title="Wedding gallery"><MediaListField value={values.galleryWedding} onChange={set('galleryWedding')} type="any" noun="wedding files" /></Panel>
        <Panel title="Corporate gallery"><MediaListField value={values.galleryCorporate} onChange={set('galleryCorporate')} type="any" noun="corporate files" /></Panel>
        <p className="text-muted">The gallery takes pictures and videos. Drag to change the order; the arrows do the same. To hide the whole section, use Settings, Sections on the site.</p>
      </div>
    </>
  )
}
