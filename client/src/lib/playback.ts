import { create } from 'zustand'
import { storage } from './analytics'

const KEY = 'sbn:paused'

/** One switch for everything that moves by itself: hero slides, project tiles and reels. */
export const usePlayback = create<{ paused: boolean; toggle: () => void }>((set, get) => ({
  paused: storage.get(KEY) === '1',
  toggle: () => { const paused = !get().paused; storage.set(KEY, paused ? '1' : '0'); set({ paused }) },
}))
