import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose'

export const ObjectId = Schema.Types.ObjectId
export const oneOf = <const T extends readonly string[]>(values: T, fallback?: T[number]) =>
  ({ type: String, enum: values as unknown as T[number][], ...(fallback ? { default: fallback } : {}) }) as {
    type: StringConstructor
    enum: T[number][]
  }

/**
 * Timestamps plus soft delete. Every read skips deleted documents unless the query
 * sets `withDeleted: true`; aggregates must filter `deletedAt: null` themselves.
 */
export function defineModel<S extends Schema>(name: string, schema: S): Model<InferSchemaType<S> & Base> {
  schema.set('timestamps', true)
  schema.set('versionKey', false)
  schema.add({ deletedAt: { type: Date, default: null } })
  const hideDeleted = function (this: mongoose.Query<unknown, unknown>) {
    if (!this.getOptions().withDeleted && this.getFilter().deletedAt === undefined) this.where({ deletedAt: null })
  }
  for (const op of ['find', 'findOne', 'findOneAndUpdate', 'countDocuments', 'updateMany', 'updateOne', 'distinct'] as const) {
    schema.pre(op, hideDeleted)
  }
  return mongoose.model(name, schema) as unknown as Model<InferSchemaType<S> & Base>
}

export interface Base {
  _id: mongoose.Types.ObjectId
  createdAt: Date
  updatedAt: Date
  deletedAt: Date | null
}

/** An id in any form Mongoose accepts: string, ObjectId or a populated document. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ref = any
