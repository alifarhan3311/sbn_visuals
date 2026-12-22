import { Component, type ReactNode } from 'react'
import { reportError } from '@/lib/monitoring'

/** A crash shows a way back instead of a black page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError = () => ({ failed: true })
  override componentDidCatch(error: unknown) { reportError(error) }
  override render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="grid min-h-svh place-items-center p-6 text-center">
        <div>
          <h1 className="display text-5xl">Dropped a frame</h1>
          <p className="mt-4 text-lg">Something broke on this page. Reloading usually fixes it.</p>
          <button type="button" onClick={() => window.location.reload()} className="meta mt-6 min-h-11 bg-paper px-5 font-semibold text-ink">Reload</button>
        </div>
      </main>
    )
  }
}
