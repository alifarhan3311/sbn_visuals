/**
 * Demo content: licensed stock footage of weddings and corporate events, flagged so the site labels it
 * as a demo. Sources and licence: client/public/demo/SOURCES.md. Replace it with real work in the admin panel.
 */
import { getSettings, Media, Project, Settings, SETTINGS_MEDIA } from '../models/index.js'
import type { Ref } from '../models/base.js'

type Image = [name: string, width: number, height: number, alt: string]
const wide = (name: string, alt: string): Image => [name, 1280, 854, alt]
const tall = (name: string, alt: string): Image => [name, 800, 1200, alt]

const IMAGES: Image[] = [
  ['hero-1', 1600, 1068, "A bride's hennaed hand in gold jewellery, held by the groom"], ['hero-2', 1600, 1068, 'A full auditorium at a conference'],
  ['hero-3', 1600, 1067, 'A couple holding hands in front of gold lights'], ['hero-4', 1600, 1067, 'A speaker on a lit conference stage'],
  tall('still-stage-1', 'A bride walking towards the wedding stage'), tall('still-stage-2', 'Bride and groom in front of a floral wall'),
  wide('still-stage-3', "The groom holding the bride's hand"), tall('still-stage-4', 'The groom seated on the wedding sofa'),
  wide('still-mehndi-1', 'Hennaed hands with flower bracelets'), tall('still-mehndi-3', 'A hennaed hand against warm lights'), tall('still-mehndi-4', 'A bride holding a gold clutch'),
  tall('still-bride-1', 'A bride in a blue embroidered dress'), wide('still-bride-2', 'The ring exchange, close up'), tall('still-bride-3', 'A groom in a cream sherwani'),
  tall('still-couple-1', 'A couple by a tall window'), tall('still-couple-2', 'A couple in white and red'), wide('still-couple-3', 'A couple holding hands in front of gold lights'),
  wide('still-conference-1', 'An audience watching a conference talk'), wide('still-conference-2', 'A speaker on a lit stage'), wide('still-conference-3', 'A speaker answering a question'), tall('still-conference-4', 'A speaker with a microphone'),
  wide('still-seminar-1', 'A presenter at a small company event'), wide('still-seminar-2', 'A full auditorium, seen from the side'),
  ['grade-wedding-before', 1280, 720, 'Wedding close-up before the grade'], ['grade-wedding-after', 1280, 720, 'Wedding close-up after the grade'],
]

const PROJECTS = [
  { file: 'wedding-stage', title: 'Baraat stage', type: 'wedding', seconds: 6, alt: 'A wedding stage covered in red roses', tags: ['wedding', 'baraat', 'stage', 'decor'], stills: ['still-stage-1', 'still-stage-2', 'still-stage-3', 'still-stage-4'], graded: true, featured: true },
  { file: 'corporate-keynote', title: 'Conference keynote', type: 'corporate', seconds: 6, alt: 'A man in a suit in front of stage lights', tags: ['corporate', 'conference', 'keynote', 'multi-camera'], stills: ['still-conference-1', 'still-conference-2', 'still-conference-3', 'still-conference-4'], featured: true },
  { file: 'wedding-mehndi', title: 'Mehndi night', type: 'wedding', seconds: 6, alt: 'Henna being applied to an arm', tags: ['wedding', 'mehndi', 'close-up'], stills: ['still-mehndi-1', 'still-mehndi-3', 'still-mehndi-4'], featured: true },
  { file: 'corporate-seminar', title: 'Business seminar', type: 'corporate', seconds: 6, alt: 'A speaker presenting to a small audience', tags: ['corporate', 'seminar', 'training'], stills: ['still-seminar-1', 'still-seminar-2'] },
  { file: 'wedding-bride', title: 'The bride', type: 'wedding', seconds: 4, alt: 'A bride under her veil, in black and white', tags: ['wedding', 'bridal', 'portrait', 'black and white'], stills: ['still-bride-1', 'still-bride-2', 'still-bride-3'] },
  { file: 'corporate-evening', title: 'Corporate evening', type: 'corporate', seconds: 6, alt: 'A hall full of guests in front of a stage', tags: ['corporate', 'gala', 'evening'], stills: ['still-seminar-2', 'still-conference-1'] },
  { file: 'wedding-couple', title: 'Couple shoot', type: 'wedding', seconds: 5, alt: 'A couple walking through a garden', tags: ['wedding', 'couple', 'outdoor'], stills: ['still-couple-1', 'still-couple-2', 'still-couple-3'] },
  { file: 'wedding-dance-v', title: 'First entry', type: 'vertical', seconds: 7, alt: 'A couple standing in low fog under hanging flowers', tags: ['reels', 'vertical', 'wedding'], stills: [], featured: true },
  { file: 'corporate-applause-v', title: 'Applause', type: 'vertical', seconds: 5, alt: 'An audience clapping', tags: ['reels', 'vertical', 'corporate'], stills: [] },
  { file: 'wedding-decor-v', title: 'Decor details', type: 'vertical', seconds: 5, alt: 'A crystal hanging from the wedding decor', tags: ['reels', 'vertical', 'wedding', 'decor'], stills: [] },
] as const

const GALLERY = {
  galleryWedding: ['still-stage-2', 'still-mehndi-1', 'wedding-dance-v', 'still-couple-3', 'still-bride-1', 'still-stage-1', 'still-bride-2', 'still-mehndi-3', 'still-couple-1', 'wedding-stage', 'still-stage-4', 'still-mehndi-4'],
  galleryCorporate: ['still-conference-2', 'still-seminar-2', 'still-conference-4', 'corporate-keynote', 'still-conference-1', 'corporate-applause-v', 'still-seminar-1', 'still-conference-3'],
}

/** The generated test clips the site first shipped with. */
const OLD = ['dusk', 'product', 'stage', 'bokeh', 'chart', 'wave', 'bokeh-v', 'product-v', 'stage-v']
const oldProjects = { slug: { $in: OLD.map((n) => `demo-${n}`) }, isPlaceholder: true, clientName: 'Demo entry' }

/** Adds the demo entries, and fills the hero, gallery and showreel only where nothing of the owner's is set. */
export async function addDemoContent() {
  const ids = new Map<string, Ref>()
  const save = async (name: string, doc: object) => {
    const publicId = `demo/${name}`
    const media = await Media.findOneAndUpdate({ publicId }, { $setOnInsert: { provider: 'static', access: 'public', ...doc }, $set: { deletedAt: null } }, { upsert: true, returnDocument: 'after', withDeleted: true })
    ids.set(name, media!._id)
  }
  const clip = (name: string, width: number, height: number, duration: number, alt: string) => {
    const url = `/demo/${name}.mp4`
    return save(name, { url, secureUrl: url, resourceType: 'video', format: 'mp4', width, height, duration, posterUrl: `/demo/${name}.webp`, alt, variants: [{ label: 'webm', url: `/demo/${name}.webm` }] })
  }
  for (const [name, width, height, alt] of IMAGES) {
    const url = `/demo/${name}.webp`
    await save(name, { url, secureUrl: url, posterUrl: url, resourceType: 'image', format: 'webp', width, height, alt })
  }
  await clip('events-reel', 1280, 720, 15, 'Demo showreel of stock wedding and corporate footage')

  for (const [order, p] of PROJECTS.entries()) {
    const vertical = p.type === 'vertical'
    await clip(p.file, vertical ? 720 : 1280, vertical ? 1280 : 720, p.seconds, p.alt)
    const slug = `demo-${p.file}`
    // An entry the owner removed or changed stays that way.
    if (await Project.findOne({ slug }).setOptions({ withDeleted: true })) continue
    await Project.create({
      slug, order, title: p.title, type: p.type, tags: [...p.tags], featured: 'featured' in p, status: 'published', isPlaceholder: true, clientName: 'Demo entry',
      reel: ids.get(p.file), cover: ids.get(p.file), stills: p.stills.map((n) => ids.get(n)),
      ...('graded' in p && { grade: { before: ids.get('grade-wedding-before'), after: ids.get('grade-wedding-after') } }),
      summary: 'Demo entry made with stock footage, not SBN work. Replace it with a real project from the admin panel.',
      brief: 'This entry shows how a case study looks once real footage and credits are added.',
      year: new Date().getFullYear(), durationSeconds: p.seconds, aspectRatios: [vertical ? '9:16' : '16:9'],
    })
  }

  const settings = await getSettings()
  const old = (await Media.find({ publicId: { $in: ['demo/showreel', 'demo/bokeh-v'] } }).setOptions({ withDeleted: true }).select('_id')).map((m) => String(m._id))
  const replaceable = (value: unknown) => !value || old.includes(String(value))
  if (replaceable(settings.showreel)) settings.set('showreel', ids.get('events-reel'))
  if (replaceable(settings.showreelVertical)) settings.set('showreelVertical', ids.get('wedding-dance-v'))
  if (!settings.heroImages.length) settings.set('heroImages', ['hero-1', 'hero-2', 'hero-3', 'hero-4'].map((n) => ids.get(n)))
  for (const [key, names] of Object.entries(GALLERY)) if (!settings.get(key).length) settings.set(key, names.map((n) => ids.get(n)))
  await settings.save()
}

/**
 * Swaps the first generated test clips for the wedding and corporate demos. Runs at start-up and does nothing
 * once those are gone, so it never touches a site whose demo entries were already replaced or removed.
 */
export async function refreshOldDemo() {
  // The reels were first published with ", vertical" in their titles, which the reels section now makes plain.
  for (const p of PROJECTS.filter((x) => x.type === 'vertical')) await Project.updateOne({ slug: `demo-${p.file}`, isPlaceholder: true, title: `${p.title}, vertical` }, { title: p.title })
  if (!(await Project.countDocuments(oldProjects))) return false
  await addDemoContent()
  // Last, so a start that fails halfway is picked up by the next one. Soft delete: the admin panel can restore them.
  const { modifiedCount } = await Project.updateMany(oldProjects, { deletedAt: new Date() })
  // Their files leave the media library too, except any that a remaining project still shows.
  const files = await Media.find({ publicId: { $in: ['demo/showreel', ...OLD.map((n) => `demo/${n}`), ...['dusk', 'product', 'stage', 'bokeh', 'grade-before', 'grade-after'].map((n) => `demo/still-${n}`)] } }).select('_id')
  for (const { _id } of files) {
    const used = await Promise.all([Project.countDocuments({ $or: ['cover', 'reel', 'stills', 'grade.before', 'grade.after', 'seo.ogImage'].map((path) => ({ [path]: _id })) }), Settings.countDocuments({ $or: SETTINGS_MEDIA.map((path) => ({ [path]: _id })) })])
    if (!used[0] && !used[1]) await Media.updateOne({ _id }, { deletedAt: new Date() })
  }
  console.log(`[demo] replaced ${modifiedCount} old demo entries with wedding and corporate ones`)
  return true
}
