import { describe, expect, it } from 'vitest'
import { packageNudge, recommendAddOns, suggestTier } from '../src/services/quote/index.js'
import { scoreLead } from '../src/services/leads/score.js'
import { daysBetween } from '../src/utils/dates.js'
import { hashPassword, verifyPassword } from '../src/utils/crypto.js'

const now = new Date('2026-12-22T00:00:00Z')
const addOn = (name: string, serviceSlugs: string[] = []) => ({ name, pricePKR: 1000, description: name, serviceSlugs })
const packages = [
  { name: 'Single', tier: 1, locationsIncluded: 1, addOns: [addOn('Vertical cuts pack', ['brand-films']), addOn('Rush delivery'), addOn('Photo set')] },
  { name: 'Campaign', tier: 2, locationsIncluded: 2, addOns: [addOn('Drone coverage', ['brand-films'])] },
  { name: 'Production', tier: 3, locationsIncluded: 4, addOns: [] },
] as never

describe('lead score', () => {
  it('explains every point and adds up', () => {
    const { score, factors } = scoreLead({ budgetRange: 'over-1m', shootDate: new Date('2026-12-30'), phone: 'x', visits: 3, margin: 'high' }, now)
    expect(score).toBe(factors.reduce((sum, f) => sum + Number(f.split(' ')[0]), 0))
    expect(score).toBe(30 + 20 + 5 + 8 + 15)
  })
  it('gives nothing for an empty lead and never passes 100', () => {
    expect(scoreLead({}, now).score).toBe(0)
    expect(scoreLead({ budgetRange: 'over-1m', shootDate: now, phone: 'x', company: 'x', message: 'x'.repeat(99), brief: { objective: 'x', deliverables: ['x'] }, visits: 9, margin: 'high' }, now).score).toBe(100)
  })
})

describe('packages', () => {
  it('suggests an upgrade only when the scope outgrows the choice', () => {
    expect(packageNudge(packages, { packageTier: 1, locationCount: 3 })).toMatchObject({ to: 'Campaign', reason: '3 locations; Single includes 1' })
    expect(packageNudge(packages, { packageTier: 3, locationCount: 3 })).toBeNull()
    expect(packageNudge(packages, { locationCount: 9 })).toBeNull()
    expect(suggestTier(packages, { locationCount: 5 })?.name).toBe('Production')
  })
  it('ranks relevant add-ons first, two to four of them', () => {
    const names = recommendAddOns(packages, { serviceSlug: 'brand-films', text: 'reels for instagram' }).map((a) => a.name)
    expect(names).toEqual(['Vertical cuts pack', 'Drone coverage'])
    expect(recommendAddOns(packages, {}).length).toBe(2)
  })
})

it('blocks each Karachi day a booking touches', () => {
  // 20:00Z is already the next day in Karachi
  expect(daysBetween(new Date('2026-12-23T20:00:00Z'), new Date('2026-12-25T10:00:00Z'))).toEqual(['2026-12-24', '2026-12-25'])
})

it('hashes passwords', async () => {
  const hash = await hashPassword('correct horse')
  expect(await verifyPassword('correct horse', hash)).toBe(true)
  expect(await verifyPassword('wrong', hash)).toBe(false)
})
