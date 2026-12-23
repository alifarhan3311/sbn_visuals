import request from 'supertest'
import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => { process.env.ORIGIN_SECRET = 'shared-secret-for-tests-only-0000' })
import { createApp } from '../src/app.js'

describe('requests passed on by the site', () => {
  const app = createApp()

  it('refuses requests that skip the site, but answers the health check', async () => {
    expect((await request(app).get('/api/nothing')).body.error.code).toBe('DIRECT_ACCESS')
    expect((await request(app).get('/api/nothing').set('x-origin-secret', 'wrong')).status).toBe(403)
    expect((await request(app).get('/api/health')).status).toBe(200)
  })
  it('lets the site through', async () => {
    const res = await request(app).get('/api/nothing').set('x-origin-secret', process.env.ORIGIN_SECRET!)
    expect(res.body.error.code).toBe('NOT_FOUND')
  })
})
