import mongoose from 'mongoose'
import { Faq, Project, Service, type Ref } from '../../models/index.js'
import { aiAvailable } from './budget.js'
import { record } from './client.js'
import { embed, EMBEDDING_SIZE } from './provider.js'

const SOURCES = {
  Project: { model: Project as mongoose.Model<any>, index: 'vector_projects', title: (d: any) => d.title, text: (d: any) => [d.title, d.type, d.summary, d.brief, (d.tags ?? []).join(', ')].filter(Boolean).join('. ') },
  Service: { model: Service as mongoose.Model<any>, index: 'vector_knowledge', title: (d: any) => d.name, text: (d: any) => [d.name, d.blurb, (d.deliverables ?? []).join(', ')].filter(Boolean).join('. ') },
  Faq: { model: Faq as mongoose.Model<any>, index: 'vector_knowledge', title: (d: any) => d.question, text: (d: any) => `${d.question} ${d.answer}` },
}
type Kind = keyof typeof SOURCES

/** Refreshes one record's vector when its text has changed. Never throws: search falls back to text matching. */
export async function embedDocument(kind: Kind, docId: string): Promise<boolean> {
  try {
    const { model, title, text } = SOURCES[kind]
    const doc = await model.findOne({ _id: docId }).select('+embeddingText +embedding')
    if (!doc) return false
    const wanted = text(doc)
    if (doc.embeddingText === wanted && doc.embedding?.length === EMBEDDING_SIZE) return true
    if (!(await aiAvailable())) return false
    const startedAt = Date.now()
    const { values, usage } = await embed(wanted, { title: title(doc) })
    await record('embedding', startedAt, usage, { ok: true })
    await model.updateOne({ _id: docId }, { embedding: values, embeddingText: wanted }, { timestamps: false })
    return true
  } catch (error) {
    console.error(`[ai] embedding ${kind} ${docId}: ${(error as Error).message}`)
    return false
  }
}

/** Nightly, for anything saved while AI was off. */
export async function embedAll(): Promise<number> {
  let done = 0
  for (const kind of Object.keys(SOURCES) as Kind[]) {
    for (const { _id } of await SOURCES[kind].model.find().select('_id').lean()) if (await embedDocument(kind, String(_id))) done++
  }
  return done
}

/** Creates the Atlas vector indexes once. Plain MongoDB has none, and search then uses text matching. */
export async function ensureVectorIndexes() {
  for (const { model, index } of Object.values(SOURCES)) {
    try {
      await model.createCollection()
      const existing = await model.collection.listSearchIndexes().toArray()
      if (existing.some((i) => i.name === index)) continue
      const filter = model === SOURCES.Project.model ? 'status' : 'isActive'
      await model.collection.createSearchIndex({ name: index, type: 'vectorSearch', definition: { fields: [{ type: 'vector', path: 'embedding', numDimensions: EMBEDDING_SIZE, similarity: 'cosine' }, { type: 'filter', path: filter }] } })
      console.log(`[ai] created ${index} on ${model.collection.name}`)
    } catch (error) {
      console.warn(`[ai] no vector search on ${model.collection.name}, using text search: ${(error as Error).message}`)
    }
  }
}

/** Ids by similarity, best first. Null when vectors cannot be used. */
export async function nearest(kind: Kind, query: string, limit: number, sessionId?: string): Promise<Ref[] | null> {
  if (!(await aiAvailable())) return null
  try {
    const startedAt = Date.now()
    const { values, usage } = await embed(query, 'query')
    await record('embedding', startedAt, usage, { ok: true, sessionId })
    const { model, index } = SOURCES[kind]
    const rows = await model.aggregate([
      { $vectorSearch: { index, path: 'embedding', queryVector: values, numCandidates: limit * 15, limit, filter: kind === 'Project' ? { status: 'published' } : { isActive: true } } },
      { $match: { deletedAt: null } }, { $project: { _id: 1 } },
    ])
    return rows.length ? rows.map((r) => r._id) : null
  } catch (error) {
    console.warn(`[ai] vector search failed: ${(error as Error).message}`)
    return null
  }
}
