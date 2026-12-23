import { fileURLToPath } from 'node:url'
import { config } from 'dotenv'
import { z } from 'zod'

// Works from src/config and from dist/src/config: the repo root is found by walking up to it.
for (const up of ['../../../.env', '../../../../.env']) {
  config({ path: fileURLToPath(new URL(up, import.meta.url)), quiet: true })
}

/** `KEY=` in a .env file arrives as an empty string; treat that as not set. */
const blank = (v: unknown) => (v === '' ? undefined : v)
const optional = z.preprocess(blank, z.string().optional())
const withDefault = (value: string) => z.preprocess(blank, z.string().default(value))

const schema = z
  .object({
    NODE_ENV: z.preprocess(blank, z.enum(['development', 'test', 'production']).default('development')),
    PORT: z.preprocess(blank, z.coerce.number().int().positive().default(5000)),
    CLIENT_URL: withDefault('http://localhost:5173').transform((v) =>
      v.split(',').map((url) => url.trim().replace(/\/$/, '')).filter(Boolean),
    ),
    API_URL: withDefault('http://localhost:5000').transform((v) => v.replace(/\/$/, '')),
    MONGODB_URI: optional,
    JWT_ACCESS_SECRET: optional,
    JWT_REFRESH_SECRET: optional,
    COOKIE_DOMAIN: optional,
    CLOUDINARY_CLOUD_NAME: optional,
    CLOUDINARY_API_KEY: optional,
    CLOUDINARY_API_SECRET: optional,
    RESEND_API_KEY: optional,
    SMTP_URL: optional,
    MAIL_FROM: withDefault('SBN Visuals <noreply@sbnvisuals.com>'),
    OWNER_NOTIFY_EMAIL: optional,
    /** Set to the built client folder to serve the site from this server too. */
    CLIENT_DIST: optional,
    /** Shared with the site's host, which adds it to every request it passes on. */
    ORIGIN_SECRET: optional,
    /** Lets whoever knows it make the first owner at /admin. Does nothing once an owner exists. */
    SETUP_CODE: z.preprocess(blank, z.string().min(12, 'use at least 12 characters').optional()),
    SENTRY_DSN: optional,
    CRON_ENABLED: z.preprocess(blank, z.enum(['true', 'false']).default('true')).transform((v) => v === 'true'),
    AI_ENABLED: z.preprocess(blank, z.enum(['true', 'false']).default('true')).transform((v) => v === 'true'),
    GEMINI_API_KEY: optional,
    GEMINI_BASE_URL: withDefault('https://generativelanguage.googleapis.com/v1beta'),
    GEMINI_MODEL: optional,
    GROQ_API_KEY: optional,
    GROQ_BASE_URL: withDefault('https://api.groq.com/openai/v1'),
    GROQ_MODEL: optional,
    AI_DAILY_TOKEN_BUDGET: z.preprocess(blank, z.coerce.number().int().nonnegative().default(2_000_000)),
    TELEGRAM_BOT_TOKEN: optional,
    TELEGRAM_CHAT_ID: optional,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return
    const need = (key: 'MONGODB_URI' | 'JWT_ACCESS_SECRET' | 'JWT_REFRESH_SECRET', min = 1) => {
      if ((env[key]?.length ?? 0) < min) {
        ctx.addIssue({ code: 'custom', path: [key], message: `required in production (at least ${min} characters)` })
      }
    }
    need('MONGODB_URI')
    need('JWT_ACCESS_SECRET', 32)
    need('JWT_REFRESH_SECRET', 32)
    if (env.JWT_ACCESS_SECRET && env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must differ from JWT_ACCESS_SECRET' })
    }
  })
  .transform((env) => ({
    ...env,
    isProduction: env.NODE_ENV === 'production',
    // Fixed development-only values, so logins survive a restart. Production refuses to start without real ones.
    JWT_ACCESS_SECRET: env.JWT_ACCESS_SECRET ?? 'development-only-access-secret-0000',
    JWT_REFRESH_SECRET: env.JWT_REFRESH_SECRET ?? 'development-only-refresh-secret-0000',
  }))

export type Env = z.output<typeof schema>

export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = schema.safeParse(source)
  if (result.success) return result.data
  const lines = result.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`)
  throw new Error(`Invalid environment:\n${lines.join('\n')}`)
}

export const env = parseEnv(process.env)
