import { create } from 'zustand'
import { storage } from './analytics'

const KEY = 'sbn:shortlist'
const initial = (): string[] => {
  try {
    const value: unknown = JSON.parse(storage.get(KEY) ?? '[]')
    return Array.isArray(value) ? value.filter((v) => typeof v === 'string') : []
  } catch {
    return []
  }
}

/** Starred projects, kept in the browser until shared as a moodboard. */
export const useShortlist = create<{ ids: string[]; toggle: (id: string) => void }>((set, get) => ({
  ids: initial(),
  toggle: (id) => {
    const ids = get().ids.includes(id) ? get().ids.filter((x) => x !== id) : [...get().ids, id]
    storage.set(KEY, JSON.stringify(ids))
    set({ ids })
  },
}))
