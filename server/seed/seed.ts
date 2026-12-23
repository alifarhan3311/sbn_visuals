/**
 * Fills an empty database. Safe to run again: it only adds what is missing and never
 * overwrites anything edited in the admin panel.
 */
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { ClientLogo, Faq, Gear, Media, Package, Project, Service, Settings, Testimonial } from '../src/models/index.js'
import { addDemoContent, refreshOldDemo } from '../src/services/demo.js'

if (!env.MONGODB_URI) throw new Error('Set MONGODB_URI in .env first')
await mongoose.connect(env.MONGODB_URI)
await Promise.all([Media, Project, Service, Settings].map((m) => (m as typeof Media).createIndexes()))

// ── settings ─ client data, verbatim from the plan ──
await Settings.updateOne({ key: 'main' }, {
  $setOnInsert: {
    brandName: 'SBN Visuals', ownerName: 'Sadiq Bin Naeem', ownerTitle: 'Director / Colorist', tagline: 'We shoot, cut, and grade.',
    phone: '0348 2830645', whatsapp: '923482830645', email: 'sadiqbinnaeem@gmail.com',
    address: 'Office # 410, 4th Floor, Noor Trade Centre, Main University Rd, Block 13 A, Gulshan-e-Iqbal, Karachi',
    mapsUrl: 'https://maps.app.goo.gl/tdRuWkoCWnKxfMD77',
    // geo, socials and portrait are left empty: owner to supply in Admin > Settings.
    deckPdfUrl: '/sbn-visuals-profile.pdf',
    seo: {
      title: 'SBN Visuals | Visual production agency, Karachi',
      description: 'SBN Visuals shoots, cuts and grades commercials, brand films, events and social video in Karachi.',
    },
    ai: { enabled: true, dailyTokenBudget: env.AI_DAILY_TOKEN_BUDGET, tokensUsedToday: 0 },
  },
}, { upsert: true })

// ── services ─ turnaround times are PLACEHOLDER, owner to confirm ──
const services = [
  ['Commercial & brand films', 'brand-films', 'One idea, shot properly. Script to final grade.', ['Concept and script', 'Directed shoot', 'Edit, sound and grade', 'Cutdowns for social'], '3 to 5 weeks', [['STORY', 80], ['SCALE', 70], ['GRADE', 90]], 'high'],
  ['Product videography', 'product-videography', 'Light, texture and movement that make the thing look worth buying.', ['Lit tabletop or lifestyle shoot', 'Macro and motion shots', 'Web and marketplace versions'], '1 to 2 weeks', [['DETAIL', 95], ['MOTION', 60], ['POLISH', 85]], 'normal'],
  ['Event coverage', 'event-coverage', 'We cover the whole day and hand you the two minutes that matter.', ['Multi-camera coverage', 'Highlight film', 'Full speeches and sets'], '3 to 7 days', [['COVERAGE', 95], ['SPEED', 85], ['STYLE', 60]], 'normal'],
  ['Photography', 'photography', 'Stills with the same light and colour as your film.', ['Campaign and product stills', 'Portraits and teams', 'Retouched, web and print files'], '3 to 7 days', [['LIGHT', 90], ['RETOUCH', 65], ['PRINT', 75]], 'normal'],
  ['Post-production & color grading', 'post-production', 'Bring your footage. We cut it, clean it and grade it.', ['Edit and assembly', 'Sound mix', 'Color grade', 'Delivery in every format you need'], '1 to 3 weeks', [['CUT', 85], ['MIX', 65], ['GRADE', 100]], 'high'],
  ['Motion graphics & VFX', 'motion-graphics', 'Titles, explainers and clean-up that never look bolted on.', ['Title and logo animation', 'Explainers', 'Screen replacement and clean-up'], '1 to 3 weeks', [['TYPE', 80], ['TRACK', 70], ['KEY', 75]], 'high'],
  ['Social-first vertical content', 'vertical-content', 'Shot for 9:16, not cropped into it.', ['Hook-first edits', 'Batches from a single shoot day', 'Captions and covers'], '3 to 7 days', [['HOOK', 95], ['PACE', 90], ['BATCH', 80]], 'normal'],
  ['Podcast & studio setups', 'podcast-studio', 'Multi-camera podcasts, recorded, cut and ready to publish.', ['Set and lighting', 'Multi-camera and clean audio', 'Full episode plus clips'], '3 to 5 days', [['AUDIO', 95], ['CAMERAS', 70], ['CLIPS', 80]], 'low'],
] as const
for (const [order, [name, slug, blurb, deliverables, turnaround, params, margin]] of services.entries()) {
  await Service.updateOne({ slug }, {
    $setOnInsert: { name, blurb, deliverables: [...deliverables], turnaround, params: params.map(([label, value]) => ({ label, value })), margin, order },
  }, { upsert: true })
}

// ── packages ─ PLACEHOLDER prices, owner to confirm. The site shows INDICATIVE until then ──
if (!(await Package.countDocuments())) {
  const vertical = { name: 'Vertical cuts pack', pricePKR: 25_000, description: 'Three 9:16 versions with captions from the same shoot', serviceSlugs: ['brand-films', 'product-videography', 'event-coverage', 'podcast-studio'] }
  const drone = { name: 'Drone coverage', pricePKR: 30_000, description: 'Half a day of aerial shots, where permission allows', serviceSlugs: ['brand-films', 'event-coverage'] }
  const subs = { name: 'English and Urdu subtitles', pricePKR: 12_000, description: 'Timed subtitle files plus a burned-in version', serviceSlugs: ['podcast-studio', 'brand-films', 'vertical-content', 'motion-graphics'] }
  const stills = { name: 'Photo set', pricePKR: 20_000, description: 'Twenty graded stills shot alongside the film', serviceSlugs: ['product-videography', 'event-coverage', 'brand-films'] }
  const rush = { name: 'Rush delivery', pricePKR: 25_000, description: 'First cut within 72 hours of the shoot', serviceSlugs: ['event-coverage', 'post-production', 'vertical-content'] }
  await Package.insertMany([
    { name: 'Single', tier: 1, startingPricePKR: 60_000, includes: ['Half-day shoot', 'One finished video up to 60s', 'Edit and grade'], excludes: ['Talent and locations'], revisionsIncluded: 2, deliveryDays: 7, locationsIncluded: 1, addOns: [vertical, subs, rush], order: 0 },
    { name: 'Campaign', tier: 2, startingPricePKR: 150_000, includes: ['Full-day shoot', 'Hero film plus three cutdowns', 'Sound mix and full grade', 'Two locations'], excludes: ['Talent and locations'], revisionsIncluded: 3, deliveryDays: 14, locationsIncluded: 2, addOns: [vertical, drone, subs, stills], order: 1 },
    { name: 'Production', tier: 3, startingPricePKR: 350_000, includes: ['Multi-day shoot', 'Script, crew and direction', 'Hero film, cutdowns and stills', 'Motion graphics'], excludes: ['Media buying'], revisionsIncluded: 4, deliveryDays: 28, locationsIncluded: 4, addOns: [drone, subs, stills, rush], order: 2 },
  ])
}

// ── gear ─ PLACEHOLDER: generic entries, owner to replace with real models ──
if (!(await Gear.countDocuments())) {
  const gear = [['camera', 'Cinema camera, A-cam'], ['camera', 'Mirrorless body, B-cam'], ['lens', 'Prime lens set'], ['lens', 'Macro lens'], ['light', 'LED key and fill kit'], ['audio', 'Wireless lavalier mics'], ['audio', 'Shotgun mic and recorder'], ['grade', 'Calibrated grading monitor']] as const
  await Gear.insertMany(gear.map(([category, name], order) => ({ category, name, note: 'Model to be confirmed', order })))
}

if (!(await Faq.countDocuments())) {
  await Faq.insertMany([
    ['Do you only work in Karachi?', 'The studio is in Gulshan-e-Iqbal, Karachi. For shoots elsewhere, tell us the city in your notes and Sadiq will confirm.'],
    ['Can you grade footage we already shot?', 'Yes. Post-production and color grading is a service on its own. Send us a sample clip and the format it was shot in.'],
    ['How do revisions work?', 'Each package includes a set number of revision rounds. You leave comments on the exact frame in your private review room and we work through them.'],
    ['How do I get a final price?', 'Rates on this site are starting points. Send your project through the export form and Sadiq replies with a quote.'],
    ['Do you shoot vertical video?', 'Yes, framed for 9:16 on set. It is not a crop of the widescreen version.'],
  ].map(([question, answer], order) => ({ question, answer, order })))
}

// ── demo projects, hero and gallery ─ PLACEHOLDER: stock footage, flagged so the site labels it as a demo ──
if (!(await refreshOldDemo()) && !(await Project.countDocuments().setOptions({ withDeleted: true }))) await addDemoContent()

// Testimonials and client logos stay empty until there are real ones.
await Promise.all([Testimonial.createCollection(), ClientLogo.createCollection()])

console.log(`Seeded: ${await Project.countDocuments()} projects, ${await Service.countDocuments()} services, ${await Package.countDocuments()} packages`)
await mongoose.disconnect()
