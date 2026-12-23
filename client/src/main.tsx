import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from '@/app/App'
import { ErrorBoundary } from '@/app/ErrorBoundary'
import { startMonitoring } from '@/lib/monitoring'
import '@/styles/globals.css'

// Refreshing the website starts it from the top again. Shared section links still open at their section,
// and other pages keep their hash (the client sign-in link carries its token there).
const { pathname, search } = window.location
const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
if (visit?.type === 'reload' && (pathname === '/' || pathname.startsWith('/work/'))) {
  history.scrollRestoration = 'manual'
  if (window.location.hash) history.replaceState(history.state, '', pathname + search)
  window.addEventListener('pagehide', () => { history.scrollRestoration = 'auto' })
}

startMonitoring()
createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
