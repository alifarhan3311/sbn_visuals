import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'
import { BrowserRouter, Route, Routes } from 'react-router'

const SitePage = lazy(() => import('@/features/site/SitePage'))
const CaseStudy = lazy(() => import('@/features/site/CaseStudy').then((m) => ({ default: m.CaseStudy })))
const MoodboardPage = lazy(() => import('@/features/site/MoodboardPage'))
const AdminApp = lazy(() => import('@/features/admin/AdminApp'))
const PortalApp = lazy(() => import('@/features/portal/PortalApp'))
const NotFound = lazy(() => import('@/features/site/Slate'))

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1, refetchOnWindowFocus: false } },
})

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<SitePage />}>
              <Route path="work/:slug" element={<Suspense fallback={null}><CaseStudy /></Suspense>} />
            </Route>
            <Route path="/moodboard/:slug" element={<MoodboardPage />} />
            <Route path="/admin/*" element={<AdminApp />} />
            <Route path="/portal/*" element={<PortalApp />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
