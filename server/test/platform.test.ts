/** Runs a whole project through the real API and database. Needs TEST_MONGODB_URI (the database is wiped). */
import mongoose from 'mongoose'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { env } from '../src/config/env.js'
import { AuditLog, Client, ClientProject, getSettings, MagicToken, MailLog, Media, Package, Project, Service, User } from '../src/models/index.js'
import { refreshOldDemo } from '../src/services/demo.js'
import { hashPassword } from '../src/utils/crypto.js'
import { totp } from '../src/utils/totp.js'

const uri = process.env.TEST_MONGODB_URI
const app = createApp()
const settle = () => new Promise((r) => setTimeout(r, 150))
const cookies = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[] ?? []).map((c) => c.split(';')[0]!)
const cookie = (res: request.Response, name: string) => cookies(res).find((c) => c.startsWith(`${name}=`))!

describe('totp', () => {
  it('matches the RFC 6238 test vectors', () => {
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ' // "12345678901234567890"
    expect(totp(secret, Math.floor(59 / 30))).toBe('287082')
    expect(totp(secret, Math.floor(1111111109 / 30))).toBe('081804')
    expect(totp(secret, Math.floor(20000000000 / 30))).toBe('353130')
  })
})

describe.skipIf(!uri)('platform', () => {
  const owner = request.agent(app)
  const editor = request.agent(app)
  const client = request.agent(app)
  const stranger = request.agent(app)
  const ids: Record<string, string> = {}

  beforeAll(async () => {
    if (!/test/.test(new URL(uri!).pathname)) throw new Error('TEST_MONGODB_URI must name a database with "test" in it, because it is wiped')
    await mongoose.connect(uri!)
    await mongoose.connection.dropDatabase()
    for (const model of Object.values(mongoose.models)) await model.createIndexes()
    await User.create({ name: 'Owner', email: 'owner@test.pk', role: 'owner', passwordHash: await hashPassword('owner-password') })
    await User.create({ name: 'Editor', email: 'editor@test.pk', role: 'editor', passwordHash: await hashPassword('editor-password') })
    await Service.create({ name: 'Brand films', slug: 'brand-films', margin: 'high' })
    await Package.create({ name: 'Single', tier: 1, startingPricePKR: 60_000, revisionsIncluded: 2, addOns: [{ name: 'Vertical cuts pack', pricePKR: 25_000, description: 'x', serviceSlugs: ['brand-films'] }] })
  })
  afterAll(() => mongoose.disconnect())

  async function upload(agent: ReturnType<typeof request.agent>, base: string, filename: string, access: string) {
    const signed = (await agent.post(`${base}/sign`).send({ filename, bytes: 5, access }).expect(200)).body.data
    const path = new URL(signed.url).pathname
    const stored = (await request(app).post(path).field('signature', signed.fields.signature).attach('file', Buffer.from('video'), filename).expect(200)).body
    return { provider: 'local', publicId: stored.public_id, signature: stored.signature, bytes: stored.bytes, resourceType: stored.resource_type, format: stored.format, access, originalName: filename }
  }

  describe('first-owner setup', () => {
    const input = { code: 'a-long-setup-code', name: 'First', email: 'first@test.pk', password: 'first-password', demoClient: true }
    afterAll(() => { env.SETUP_CODE = undefined })

    it('stays closed without a code on the server, and once an owner exists', async () => {
      expect((await request(app).get('/api/auth/setup')).body.data.open).toBe(false)
      env.SETUP_CODE = input.code
      expect((await request(app).get('/api/auth/setup')).body.data.open).toBe(false)
      await request(app).post('/api/auth/setup').send(input).expect(403)
    })

    it('makes one owner and a demo client when there is none', async () => {
      env.SETUP_CODE = input.code
      await User.updateMany({ role: 'owner' }, { role: 'editor' })
      expect((await request(app).get('/api/auth/setup')).body.data.open).toBe(true)
      await request(app).post('/api/auth/setup').send({ ...input, code: 'wrong' }).expect(401)
      const res = await request(app).post('/api/auth/setup').send(input).expect(200)
      const token = new URL(res.body.data.clientLink).hash.slice(1)
      await request(app).post('/api/auth/magic-verify').send({ token }).expect(200)
      await request(app).post('/api/auth/login').send({ email: input.email, password: input.password }).expect(200)
      await request(app).post('/api/auth/setup').send(input).expect(403)
      await User.deleteOne({ email: input.email })
      await User.updateOne({ email: 'owner@test.pk' }, { role: 'owner' })
      const demo = await Client.findOneAndDelete({ email: 'demo-client@example.com' })
      await ClientProject.deleteMany({ clientId: demo!._id })
      await MagicToken.deleteMany({ clientId: demo!._id })
    })
  })

  describe('sign-in', () => {
    it('rejects bad passwords and anonymous access', async () => {
      await request(app).post('/api/auth/login').send({ email: 'owner@test.pk', password: 'nope' }).expect(401)
      await request(app).get('/api/admin/leads').expect(401)
      await request(app).get('/api/client/projects').expect(401)
    })
    it('blocks writes from other origins', async () => {
      const res = await request(app).post('/api/auth/login').set('Origin', 'https://evil.example').send({ email: 'owner@test.pk', password: 'owner-password' })
      expect(res.body.error.code).toBe('BAD_ORIGIN')
    })
    it('signs in, and never returns secrets', async () => {
      const res = await owner.post('/api/auth/login').send({ email: 'OWNER@test.pk', password: 'owner-password' }).expect(200)
      expect(JSON.stringify(res.body)).not.toMatch(/hash|secret/i)
      expect(String(res.headers['set-cookie'])).toMatch(/HttpOnly/)
      await editor.post('/api/auth/login').send({ email: 'editor@test.pk', password: 'editor-password' }).expect(200)
    })
    it('rotates refresh tokens and ends the session when an old one is replayed', async () => {
      const login = await request(app).post('/api/auth/login').send({ email: 'editor@test.pk', password: 'editor-password' })
      const first = cookie(login, 'sbn_refresh')
      const second = cookie(await request(app).post('/api/auth/refresh').set('Cookie', first).expect(200), 'sbn_refresh')
      expect(second).not.toBe(first)
      // Within the grace period (two tabs) the old token still works but is not rotated.
      expect(cookie(await request(app).post('/api/auth/refresh').set('Cookie', first).expect(200), 'sbn_refresh')).toBeUndefined()
      await User.updateOne({ email: 'editor@test.pk' }, { $set: { 'sessions.$[].rotatedAt': new Date(Date.now() - 60_000) } })
      await request(app).post('/api/auth/refresh').set('Cookie', first).expect(401)
      await request(app).post('/api/auth/refresh').set('Cookie', second).expect(401)
    })
    it('supports two-step sign-in and refuses a reused code', async () => {
      const { secret } = (await editor.post('/api/admin/account/2fa/setup').expect(200)).body.data
      const step = Math.floor(Date.now() / 30_000)
      await editor.post('/api/admin/account/2fa').send({ enable: true, code: totp(secret, step - 1) }).expect(200)
      const login = { email: 'editor@test.pk', password: 'editor-password' }
      expect((await request(app).post('/api/auth/login').send(login)).body.data).toEqual({ twoFactorRequired: true })
      const code = totp(secret, step + 1)
      await request(app).post('/api/auth/login').send({ ...login, code }).expect(200)
      await request(app).post('/api/auth/login').send({ ...login, code }).expect(401)
    })
    it('keeps owner pages from editors', async () => {
      for (const path of ['users', 'audit', 'ai-usage']) await editor.get(`/api/admin/${path}`).expect(403)
      await editor.put('/api/admin/settings').send({ brandName: 'x' }).expect(403)
      await owner.get('/api/admin/users').expect(200)
    })
  })

  describe('content', () => {
    it('creates a project, publishes it, edits one field without resetting others', async () => {
      const made = (await owner.post('/api/admin/projects').send({ title: 'First Film!', featured: true, tags: ['city'] }).expect(201)).body.data
      expect(made).toMatchObject({ slug: 'first-film', status: 'draft' })
      await request(app).get('/api/public/projects/first-film').expect(404)
      await owner.post(`/api/admin/projects/${made._id}/publish`).send({}).expect(200)
      const patched = (await owner.patch(`/api/admin/projects/${made._id}`).send({ summary: 'New' }).expect(200)).body.data
      expect(patched).toMatchObject({ summary: 'New', featured: true, status: 'published', tags: ['city'] })
      const shown = (await request(app).get('/api/public/projects/first-film').expect(200)).body.data
      expect(shown.stats).toBeUndefined()
      const twin = (await owner.post('/api/admin/projects').send({ title: 'First film' }).expect(201)).body.data
      expect(twin.slug).toBe('first-film-2')
      ids.project = made._id
    })
    it('soft deletes and restores', async () => {
      await owner.delete(`/api/admin/projects/${ids.project}`).expect(200)
      await request(app).get('/api/public/projects/first-film').expect(404)
      expect(await Project.countDocuments({ _id: ids.project }).setOptions({ withDeleted: true })).toBe(1)
      await owner.post(`/api/admin/projects/${ids.project}/restore`).expect(200)
      await request(app).get('/api/public/projects/first-film').expect(200)
    })
    it('uploads media, refuses forged results, and protects files in use', async () => {
      const result = await upload(owner, '/api/admin/media', 'cover.jpg', 'public')
      await owner.post('/api/admin/media').send({ ...result, bytes: 999 }).expect(400)
      const media = (await owner.post('/api/admin/media').send(result).expect(201)).body.data
      await owner.patch(`/api/admin/projects/${ids.project}`).send({ cover: media._id }).expect(200)
      const refused = await owner.delete(`/api/admin/media/${media._id}`).expect(409)
      expect(refused.body.error.message).toContain('First Film!')
      await owner.patch(`/api/admin/projects/${ids.project}`).send({ cover: null }).expect(200)
      await owner.delete(`/api/admin/media/${media._id}`).expect(200)
      await owner.post('/api/admin/media/sign').send({ filename: 'run.exe', bytes: 5 }).expect(400)
    })
    it('writes an audit entry for changes', async () => {
      const entry = await AuditLog.findOne({ model: 'Project', action: 'update' }).lean()
      expect(entry).toMatchObject({ actorName: 'Owner', after: { summary: 'New' } })
    })
    it('rejects unsafe links and unknown sections in settings', async () => {
      await owner.put('/api/admin/settings').send({ mapsUrl: 'javascript:alert(1)' }).expect(400)
      await owner.put('/api/admin/settings').send({ sectionOrder: ['hero'] }).expect(400)
      await owner.put('/api/admin/settings').send({ brandName: 'SBN Visuals', paymentNote: 'Bank details', sectionVisibility: { studio: false } }).expect(200)
      const shown = (await request(app).get('/api/public/settings').expect(200)).body.data
      expect(shown.sectionVisibility).toEqual({ studio: false })
      expect(shown.paymentNote).toBeUndefined()
      expect(shown.ai).toBeUndefined()
    })
    it('lets an editor change the hero pictures and gallery, in order, with real public files only', async () => {
      const file = (publicId: string, more = {}) => Media.create({ publicId, url: `/${publicId}`, ...more })
      const [a, b, film, secret] = await Promise.all([file('a'), file('b'), file('film', { resourceType: 'video' }), file('secret', { access: 'private' })])
      const put = (body: object) => editor.put('/api/admin/homepage').send(body)
      await stranger.put('/api/admin/homepage').send({ heroImages: [] }).expect(401)
      await put({ heroImages: [film.id] }).expect(400)
      await put({ galleryWedding: [secret.id] }).expect(400)
      await put({ galleryWedding: [a.id, a.id] }).expect(400)
      await put({ heroImages: [b.id, a.id], galleryWedding: [a.id, film.id] }).expect(200)
      await put({ galleryCorporate: [b.id] }).expect(200)
      const shown = (await request(app).get('/api/public/settings').expect(200)).body.data
      expect(shown.heroImages.map((m: { url: string }) => m.url)).toEqual(['/b', '/a'])
      expect(shown.galleryWedding).toHaveLength(2)
      expect(shown.galleryCorporate).toHaveLength(1)
      await owner.delete(`/api/admin/media/${a.id}`).expect(409)
      await put({ heroImages: [], galleryWedding: [], galleryCorporate: [] }).expect(200)
    })
    it('adds the gallery to a section order saved before it existed', async () => {
      await mongoose.connection.collection('settings').updateOne({ key: 'main' }, { $set: { sectionOrder: ['hero', 'services', 'work', 'process', 'studio', 'export'] } })
      const { sectionOrder } = (await request(app).get('/api/public/settings').expect(200)).body.data
      expect(sectionOrder).toEqual(['hero', 'services', 'work', 'gallery', 'process', 'studio', 'export'])
      await owner.put('/api/admin/settings').send({ sectionOrder }).expect(200)
    })
    it('swaps the old demo entries once and leaves real projects and chosen pictures alone', async () => {
      expect(await refreshOldDemo()).toBe(false)
      const old = await Project.create({ title: 'Skyline at dusk', slug: 'demo-dusk', isPlaceholder: true, clientName: 'Demo entry' })
      const mine = await Media.create({ publicId: 'mine', url: '/mine' })
      const settings = await getSettings()
      await settings.set({ heroImages: [mine._id] }).save()
      expect(await refreshOldDemo()).toBe(true)
      expect(await Project.findById(old._id)).toBeNull()
      expect(await Project.countDocuments({ slug: 'first-film' })).toBe(1)
      const demo = await Project.find({ slug: /^demo-/ }).lean()
      expect(demo).toHaveLength(10)
      expect(demo.every((p) => p.isPlaceholder)).toBe(true)
      const after = await getSettings()
      expect(after.heroImages.map(String)).toEqual([String(mine._id)])
      expect(after.galleryWedding.length).toBeGreaterThan(5)
      expect(await refreshOldDemo()).toBe(false)
      await Project.updateMany({ slug: /^demo-/ }, { deletedAt: new Date() })
    })
  })

  describe('a project from enquiry to delivery', () => {
    it('takes an enquiry, hides the estimate, ignores bots', async () => {
      const lead = { name: '=Ayesha', email: 'Client@test.pk', phone: '0300', serviceSlug: 'brand-films', budgetRange: 'over-1m', message: 'Two reels', packageTier: 1, addOnNames: ['Vertical cuts pack', 'Made up'] }
      const res = await request(app).post('/api/public/leads').send(lead).expect(201)
      expect(res.body.data).toEqual({ received: true })
      await request(app).post('/api/public/leads').send({ ...lead, website: 'spam' }).expect(201)
      const leads = (await owner.get('/api/admin/leads').expect(200)).body.data
      expect(leads.total).toBe(1)
      expect(leads.items[0]).toMatchObject({ email: 'client@test.pk', status: 'new', estimate: { minPKR: 85_000, approvedByAdmin: false }, recommendedAddOns: [{ name: 'Vertical cuts pack', pricePKR: 25_000 }] })
      expect(leads.items[0].score).toBeGreaterThan(40)
      ids.lead = leads.items[0]._id
      await settle()
      expect(await MailLog.countDocuments({ template: 'new-lead' })).toBe(1)
      expect((await owner.get('/api/admin/leads/export.csv')).text).toContain(`"'=Ayesha"`)
    })
    it('converts the lead and invites the client', async () => {
      const res = await owner.post(`/api/admin/leads/${ids.lead}/convert`).send({ title: 'Launch film' }).expect(201)
      ids.clientProject = res.body.data.projectId
      ids.client = res.body.data.clientId
      await owner.post(`/api/admin/leads/${ids.lead}/convert`).send({ title: 'Again' }).expect(409)
    })
    it('signs the client in once per link', async () => {
      const mail = await MailLog.findOne({ template: 'portal-invite' }).lean()
      const token = mail!.html!.match(/portal\/verify#([\w-]+)/)![1]
      await client.post('/api/auth/magic-verify').send({ token }).expect(200)
      await request(app).post('/api/auth/magic-verify').send({ token }).expect(401)
      expect((await client.get('/api/client/projects').expect(200)).body.data).toHaveLength(1)
    })
    it('gives an owner a one-time link to pass on, and nobody else', async () => {
      await editor.post(`/api/admin/clients/${ids.client}/link`).expect(403)
      const { url } = (await owner.post(`/api/admin/clients/${ids.client}/link`).expect(200)).body.data
      const token = url.split('/portal/verify#')[1]
      const phone = request.agent(app)
      await phone.post('/api/auth/magic-verify').send({ token }).expect(200)
      expect((await phone.get('/api/client/projects').expect(200)).body.data).toHaveLength(1)
      await request(app).post('/api/auth/magic-verify').send({ token }).expect(401)
    })
    it('does not reveal who is a client', async () => {
      const known = await request(app).post('/api/auth/magic-link').send({ email: 'client@test.pk' })
      const unknown = await request(app).post('/api/auth/magic-link').send({ email: 'nobody@test.pk' })
      expect(unknown.body).toEqual(known.body)
      await settle()
      expect(await MagicToken.countDocuments()).toBe(3)
    })
    it('delivers a version for review', async () => {
      const media = (await owner.post('/api/admin/media').send(await upload(owner, '/api/admin/media', 'cut.mp4', 'private')).expect(201)).body.data
      expect(media.url).toBeDefined()
      const v1 = (await owner.post('/api/admin/deliverables').send({ clientProjectId: ids.clientProject, media: media._id, notesFromTeam: 'First cut' }).expect(201)).body.data
      expect(v1).toMatchObject({ version: 1, label: 'v1' })
      ids.media = media._id
      ids.v1 = v1._id
      const room = (await client.get(`/api/client/deliverables/${ids.v1}`).expect(200)).body.data
      const url = new URL(room.media.url)
      await request(app).get(url.pathname).expect(403)
      await request(app).get(url.pathname + url.search).expect(200)
    })
    it('collects comments, then a revision round', async () => {
      await client.post(`/api/client/deliverables/${ids.v1}/request-changes`).expect(400)
      const made = (await client.post('/api/client/comments').send({ deliverableId: ids.v1, timecodeSeconds: 84.4, body: 'Too dark', annotation: { type: 'rect', points: [[0.1, 0.1], [0.5, 0.5]], color: '#FF3B00' } }).expect(201)).body.data
      expect(made.timecodeDisplay).toBe('00:01:24')
      ids.comment = made._id
      await owner.post(`/api/admin/comments/${made._id}/replies`).send({ body: 'On it' }).expect(201)
      const both = await Promise.all([1, 2].map(() => client.post(`/api/client/deliverables/${ids.v1}/request-changes`)))
      expect(both.some((r) => r.status === 200)).toBe(true)
      expect((await client.get(`/api/client/projects/${ids.clientProject}`)).body.data.revisionsUsed).toBe(1)
    })
    it('keeps other clients out', async () => {
      const other = await Client.create({ name: 'Other', email: 'other@test.pk', portalEnabled: true })
      const { sendMagicLink } = await import('../src/routes/auth.js')
      await sendMagicLink(other, 'login')
      const mail = await MailLog.findOne({ to: 'other@test.pk' }).lean()
      await stranger.post('/api/auth/magic-verify').send({ token: mail!.html!.match(/verify#([\w-]+)/)![1] }).expect(200)
      await stranger.get(`/api/client/projects/${ids.clientProject}`).expect(404)
      await stranger.get(`/api/client/deliverables/${ids.v1}`).expect(404)
      await stranger.post('/api/client/comments').send({ deliverableId: ids.v1, timecodeSeconds: 1, body: 'x' }).expect(404)
      await stranger.patch(`/api/client/comments/${ids.comment}`).send({ body: 'x' }).expect(404)
      await stranger.get(`/api/client/messages?projectId=${ids.clientProject}`).expect(404)
      await stranger.get('/api/admin/leads').expect(401)
    })
    it('approves the next version and closes comments', async () => {
      const v2 = (await owner.post('/api/admin/deliverables').send({ clientProjectId: ids.clientProject, media: ids.media }).expect(201)).body.data
      expect(v2.version).toBe(2)
      ids.v2 = v2._id
      await client.post(`/api/client/deliverables/${v2._id}/approve`).expect(200)
      await client.post('/api/client/comments').send({ deliverableId: v2._id, timecodeSeconds: 1, body: 'late' }).expect(409)
      await client.post(`/api/client/deliverables/${v2._id}/request-changes`).expect(409)
    })
    it('invoices with server-side totals and unlocks downloads on payment', async () => {
      const invoice = (await owner.post('/api/admin/invoices').send({ clientId: ids.client, clientProjectId: ids.clientProject, items: [{ description: 'Film', qty: 2, unitPricePKR: 50_000, totalPKR: 1 }], discountPKR: 10_000 }).expect(201)).body.data
      expect(invoice).toMatchObject({ subtotalPKR: 100_000, totalPKR: 90_000, paymentNote: 'Bank details' })
      expect(invoice.number).toMatch(/^SBN-\d{4}-001$/)
      expect((await client.get('/api/client/invoices')).body.data).toHaveLength(0)
      await owner.post(`/api/admin/invoices/${invoice._id}/send`).expect(200)
      expect((await Client.findById(ids.client))!.totalBilled).toBe(90_000)
      const pdf = await client.get(`/api/client/invoices/${invoice._id}/pdf`).expect(200)
      expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-')
      await stranger.get(`/api/client/invoices/${invoice._id}/pdf`).expect(404)

      await owner.patch(`/api/admin/deliverables/${ids.v2}`).send({ downloadEnabled: true }).expect(200)
      const locked = await client.get(`/api/client/deliverables/${ids.v2}/download`).expect(403)
      expect(locked.body.error.message).toContain('invoice is paid')
      await owner.patch(`/api/admin/invoices/${invoice._id}`).send({ status: 'paid' }).expect(200)
      const file = new URL((await client.get(`/api/client/deliverables/${ids.v2}/download`).expect(200)).body.data.url)
      expect((await request(app).get(file.pathname + file.search).expect(200)).headers['content-disposition']).toContain('attachment')
      expect((await owner.get('/api/admin/dashboard').expect(200)).body.data.revenuePKR).toBe(90_000)
    })
    it('records acceptance of the exact terms shown', async () => {
      await owner.patch(`/api/admin/client-projects/${ids.clientProject}`).send({ contract: { terms: 'Half up front.' } }).expect(200)
      const path = `/api/client/projects/${ids.clientProject}/contract/accept`
      await client.post(path).send({ accept: true, terms: 'Something else' }).expect(409)
      await client.post(path).send({ accept: true, terms: 'Half up front.' }).expect(200)
      await owner.patch(`/api/admin/client-projects/${ids.clientProject}`).send({ contract: { terms: 'New terms.' } }).expect(200)
      expect((await client.get(`/api/client/projects/${ids.clientProject}`)).body.data.contract.acceptedAt).toBeUndefined()
    })
    it('takes client files, messages and stage changes', async () => {
      const file = await upload(client, `/api/client/projects/${ids.clientProject}/assets`, 'logo.pdf', 'private')
      await client.post(`/api/client/projects/${ids.clientProject}/assets`).send(file).expect(201)
      await client.post('/api/client/messages').send({ projectId: ids.clientProject, body: 'Hello' }).expect(201)
      await owner.post(`/api/admin/client-projects/${ids.clientProject}/stage`).send({ stage: 'complete' }).expect(200)
      const project = (await client.get(`/api/client/projects/${ids.clientProject}`)).body.data
      expect(project).toMatchObject({ stage: 'complete', upsells: [{ name: 'Vertical cuts pack', pricePKR: 25_000 }] })
      expect(project.assets).toHaveLength(1)
      const space = (await owner.get(`/api/admin/client-projects/${ids.clientProject}/workspace`).expect(200)).body.data
      expect(space.deliverables[1].comments).toEqual({ open: 1, total: 1 })
      expect(space.messages[0].body).toBe('Hello')
    })
    it('warns about double bookings and blocks confirmed days on the site', async () => {
      const shoot = { title: 'Shoot', start: '2027-03-01T00:00:00+05:00', end: '2027-03-02T00:00:00+05:00', status: 'confirmed' }
      await owner.post('/api/admin/bookings').send(shoot).expect(201)
      await owner.post('/api/admin/bookings').send({ ...shoot, title: 'Clash' }).expect(409)
      await owner.post('/api/admin/bookings').send({ ...shoot, title: 'Clash', allowConflict: true }).expect(201)
      expect((await request(app).get('/api/public/availability')).body.data.blocked).toEqual(['2027-03-01', '2027-03-02'])
      const res = await request(app).post('/api/public/leads').send({ name: 'x', email: 'x@test.pk', shootDate: '2027-03-01' }).expect(400)
      expect(res.body.error.message).toContain('already booked')
    })
    it('shuts the portal when access is removed', async () => {
      await owner.patch(`/api/admin/clients/${ids.client}`).send({ portalEnabled: false }).expect(200)
      await client.get('/api/client/projects').expect(401)
    })
  })
})
