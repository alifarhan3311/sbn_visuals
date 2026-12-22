import { defineConfig } from 'vitest/config'

// Tests never touch the database in .env. Set TEST_MONGODB_URI to also run the end-to-end API tests.
export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', MONGODB_URI: '', OWNER_NOTIFY_EMAIL: 'owner@test.pk', RATE_LIMIT_OFF: 'true', GEMINI_API_KEY: '', GROQ_API_KEY: '', RESEND_API_KEY: '', SMTP_URL: '', CLOUDINARY_CLOUD_NAME: '', TELEGRAM_BOT_TOKEN: '' },
    fileParallelism: false,
    hookTimeout: 30_000,
  },
})
