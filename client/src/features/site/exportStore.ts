import { create } from 'zustand'
import type { Brief } from '@/types/api'

/** What other sections have picked for the export form. */
interface ExportState {
  service: string
  tier?: 1 | 2 | 3
  brief?: Brief
  date?: string
  locations?: number
  setService: (service: string) => void
  setTier: (tier: 1 | 2 | 3 | undefined) => void
  setBrief: (brief: Brief | undefined) => void
  setDate: (date: string) => void
  setLocations: (locations: number) => void
}

export const useExport = create<ExportState>((set) => ({
  service: new URLSearchParams(window.location.search).get('service') ?? '',
  setService: (service) => set({ service }),
  setTier: (tier) => set({ tier }),
  setBrief: (brief) => set({ brief }),
  setDate: (date) => set({ date }),
  setLocations: (locations) => set({ locations }),
}))
