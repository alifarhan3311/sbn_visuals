import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { parseEnv } from '../src/config/env.js'

const app = createApp()

describe('env', () => {
  it('treats blank values as unset and applies defaults', () => {
    const env = parseEnv({ PORT: '', MONGODB_URI: '', AI_ENABLED: 'false', CLIENT_URL: 'https://a.com/, https://b.com' })
    expect(env).toMatchObject({ PORT: 5000, AI_ENABLED: false, CLIENT_URL: ['https://a.com', 'https://b.com'] })
    expect(env.MONGODB_URI).toBeUndefined()
  })
  it('refuses to start production without a database and real secrets', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/MONGODB_URI[\s\S]*JWT_ACCESS_SECRET[\s\S]*JWT_REFRESH_SECRET/)
  })
})

describe('http', () => {
  it('reports health', async () => {
    const res = await request(app).get('/api/health').expect(200)
    expect(res.body.ok).toBe(true)
  })
  it('uses the error envelope for unknown routes and malformed JSON', async () => {
    const missing = await request(app).get('/api/nope').expect(404)
    expect(missing.body).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } })
    const bad = await request(app).post('/api/health').type('json').send('{').expect(400)
    expect(bad.body).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } })
  })
  it('only allows whitelisted origins', async () => {
    const good = await request(app).get('/api/health').set('Origin', 'http://localhost:5173')
    expect(good.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    const evil = await request(app).get('/api/health').set('Origin', 'https://evil.example')
    expect(evil.headers['access-control-allow-origin']).toBeUndefined()
  })
})
