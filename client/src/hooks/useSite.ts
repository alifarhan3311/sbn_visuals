import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import type { ClientLogo, Faq, Gear, Package, Project, Service, SiteSettings, Testimonial } from '@/types/api'

const usePublic = <T,>(key: string) => useQuery({ queryKey: ['public', key], queryFn: ({ signal }) => api.get<T>(`/public/${key}`, signal), staleTime: 5 * 60_000 })

export const useSettings = () => usePublic<SiteSettings>('settings')
export const useProjects = () => usePublic<{ items: Project[]; total: number }>('projects?limit=60')
export const useServices = () => usePublic<Service[]>('services')
export const usePackages = () => usePublic<Package[]>('packages')
export const useGear = () => usePublic<Gear[]>('gear')
export const useFaqs = () => usePublic<Faq[]>('faqs')
export const useTestimonials = () => usePublic<Testimonial[]>('testimonials')
export const useClientLogos = () => usePublic<ClientLogo[]>('client-logos')
export const useAvailability = () => usePublic<{ blocked: string[] }>('availability')
