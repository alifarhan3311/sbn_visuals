/**
 * An owner for /admin and a demo client for /portal: npm run accounts -- you@example.com "Your Name" [https://site]
 * The password is made here and shown only in this terminal. Safe to run again: an existing owner keeps their
 * password, and the demo client gets a fresh sign-in link.
 */
import mongoose from 'mongoose'
import { env } from '../src/config/env.js'
import { Client, ClientProject, Deliverable, Media, User } from '../src/models/index.js'
import { createMagicLink } from '../src/routes/auth.js'
import { hashPassword, randomToken } from '../src/utils/crypto.js'

const [address, name = 'Owner', site = 'https://sbn-visuals.vercel.app'] = process.argv.slice(2)
if (!address?.includes('@')) throw new Error('Usage: npm run accounts -- you@example.com "Your Name"')
if (!env.MONGODB_URI) throw new Error('Set MONGODB_URI in .env first')
const email = address.toLowerCase()
await mongoose.connect(env.MONGODB_URI)
await Promise.all([User.createIndexes(), Client.createIndexes()])

const existing = await User.findOne({ email })
const password = randomToken(12)
if (!existing) await User.create({ name, email, role: 'owner', passwordHash: await hashPassword(password) })

const client = await Client.findOneAndUpdate(
  { email: 'demo-client@example.com' },
  { $set: { portalEnabled: true }, $setOnInsert: { name: 'Demo Client', company: 'Demo entry', notes: 'Made by npm run accounts. Archive it before launch.' } },
  { upsert: true, returnDocument: 'after' },
)
let project = await ClientProject.findOne({ clientId: client._id })
if (!project) {
  project = await ClientProject.create({
    clientId: client._id, title: 'Demo wedding film', description: 'A demo project, to try the client panel.',
    stage: 'edit', stageHistory: ['pre-pro', 'shoot', 'edit'].map((stage) => ({ stage, by: 'Demo' })),
  })
}
const film = await Media.findOne({ resourceType: 'video', url: /^\/demo\/.*(?<!-v)\.mp4$/ })
if (film && !(await Deliverable.exists({ clientProjectId: project._id }))) {
  await Deliverable.create({ clientProjectId: project._id, version: 1, label: 'First cut (demo)', media: film._id, posterUrl: film.posterUrl, durationSeconds: film.duration, notesFromTeam: 'Demo film. Leave a comment on any moment.' })
}
const link = await createMagicLink(client._id, 'invite', site)

console.log(`
ADMIN   ${site}/admin
  Email:    ${email}
  Password: ${existing ? `not changed, this account was already here. For a new one: npm run create-owner -- ${email}` : password}

CLIENT  no password, this link signs in once and lasts 7 days:
  ${link}
  For another link: Admin > Clients > Demo Client > Get sign-in link

Database: ${mongoose.connection.name}`)

if (!existing) {
  // Proves that the live site reads this same database.
  const live = await fetch(`${site}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }), signal: AbortSignal.timeout(90_000) }).then((r) => r.status, () => 0)
  console.log(live === 200 ? 'Checked: this password works on the site.' : `The site did not accept this sign-in (${live || 'no answer'}). Wait a minute and try it by hand.`)
}
await mongoose.disconnect()
