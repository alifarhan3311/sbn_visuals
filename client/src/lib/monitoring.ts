let report: (error: unknown) => void = () => {}

/** Error reports, only when a DSN is set. Loaded after the page, and sent without personal data. */
export function startMonitoring() {
  const dsn: string | undefined = import.meta.env.VITE_SENTRY_DSN
  if (!dsn) return
  const early: unknown[] = []
  report = (error) => { early.push(error) }
  void import('@sentry/browser').then((Sentry) => {
    Sentry.init({
      dsn, environment: import.meta.env.MODE, tracesSampleRate: 0,
      // Clicks and typed text stay in the browser, and so do sign-in tokens in links.
      integrations: (all) => all.filter((i) => i.name !== 'Breadcrumbs'),
      beforeSend: (event) => {
        delete event.user
        if (event.request) event.request = { url: event.request.url?.split('?')[0] }
        return event
      },
    })
    report = (error) => { Sentry.captureException(error) }
    early.forEach(report)
  }).catch(() => {})
}

export const reportError = (error: unknown) => report(error)
