import { Client, ClientProject, Deliverable, Media } from '../models/index.js'

/** A client with one project and one film to review, for trying the portal. Running it again adds nothing twice. */
export async function addDemoClient() {
  const client = await Client.findOneAndUpdate(
    { email: 'demo-client@example.com' },
    { $set: { portalEnabled: true }, $setOnInsert: { name: 'Demo Client', company: 'Demo entry', notes: 'Added to try the client panel. Turn off portal access before launch.' } },
    { upsert: true, returnDocument: 'after' },
  )
  const project = (await ClientProject.findOne({ clientId: client._id })) ?? (await ClientProject.create({
    clientId: client._id, title: 'Demo wedding film', description: 'A demo project, to try the client panel.',
    stage: 'edit', stageHistory: ['pre-pro', 'shoot', 'edit'].map((stage) => ({ stage, by: 'Demo' })),
  }))
  const film = await Media.findOne({ resourceType: 'video', url: /^\/demo\/.*(?<!-v)\.mp4$/ })
  if (film && !(await Deliverable.exists({ clientProjectId: project._id }))) {
    await Deliverable.create({ clientProjectId: project._id, version: 1, label: 'First cut (demo)', media: film._id, posterUrl: film.posterUrl, durationSeconds: film.duration, notesFromTeam: 'Demo film. Leave a comment on any moment.' })
  }
  return client
}
