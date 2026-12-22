import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import { api } from '@/lib/api'
import type { AdminUser } from '@/types/admin'

export type Me = AdminUser & { twoFactorEnabled: boolean }
const Context = createContext<Me | null>(null)
export const AdminProvider = Context.Provider
export const useAdmin = () => useContext(Context)!

/** The access cookie is short-lived, so an empty answer gets one refresh before asking for a password. */
export const useAdminSession = () => useQuery({
  queryKey: ['auth', 'admin'], staleTime: Infinity, retry: false,
  queryFn: async () => {
    const me = () => api.get<{ admin: Me | null }>('/auth/me').then((d) => d.admin)
    return (await me()) ?? (await api.post('/auth/refresh').then(me, () => null))
  },
})
export function useRefreshAdmin() {
  const client = useQueryClient()
  return () => void client.invalidateQueries({ queryKey: ['auth', 'admin'] })
}
