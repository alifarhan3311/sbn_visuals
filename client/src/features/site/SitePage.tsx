import { SiteLayout } from './SiteLayout'

const CLIPS = [['hero', 'C01_HERO'], ['work', 'C02_WORK'], ['services', 'C03_SERVICES'], ['process', 'C04_PROCESS'], ['studio', 'C05_STUDIO'], ['export', 'C06_EXPORT']]

export default function SitePage() {
  return (
    <SiteLayout>
      {CLIPS.map(([id, label]) => (
        <section key={id} id={id} data-clip={label} tabIndex={-1} className="min-h-screen px-6 py-24">
          <p className="meta text-muted">{label}</p>
          <h2 className="display mt-8 text-8xl">{id}</h2>
          <p className="meta hatch mt-8 grid aspect-video max-w-2xl place-items-center border border-line text-muted">MEDIA OFFLINE</p>
        </section>
      ))}
    </SiteLayout>
  )
}
