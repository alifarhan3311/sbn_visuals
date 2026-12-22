import * as Sentry from '@sentry/node'
import { env } from './env.js'

if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: 0,
    // Error reports leave our servers, so they carry where it broke, not who was there.
    beforeSend: (event) => {
      delete event.user
      delete event.breadcrumbs
      if (event.request) event.request = { method: event.request.method, url: event.request.url?.split('?')[0] }
      return event
    },
  })
}

export const reportError = (error: unknown) => { if (env.SENTRY_DSN) Sentry.captureException(error) }
