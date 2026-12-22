import { describe, expect, it } from 'vitest'
import { withMeta } from '../src/routes/pages.js'

const html = '<html><head><title>Old</title><meta name="description" content="old" /><meta property="og:image" content="x" /><script src="/assets/a.js"></script></head><body></body></html>'

describe('page tags', () => {
  it('replaces the old tags and keeps the scripts', () => {
    const out = withMeta(html, { title: 'Amber', description: 'Glass', path: '/work/amber', image: '/demo/a.webp' })
    expect(out.match(/<title>/g)).toHaveLength(1)
    expect(out).toContain('<title>Amber</title>')
    expect(out).not.toContain('old')
    expect(out).toMatch(/og:image" content="https?:\/\/[^"]+\/demo\/a\.webp"/)
    expect(out).toContain('/assets/a.js')
  })
  it('cannot be broken out of by a project title', () => {
    const out = withMeta(html, { title: '</title><script>alert(1)</script>$&', description: '"><img onerror=x>', path: '/' })
    expect(out).not.toContain('<script>alert')
    expect(out).not.toContain('"><img')
    expect(out).toContain('$&amp;')
  })
})
