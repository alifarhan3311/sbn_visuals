import { DAY_MS } from '../../utils/dates.js'

export interface ScoreInput {
  budgetRange?: string | null
  shootDate?: Date | null
  phone?: string | null
  company?: string | null
  message?: string | null
  brief?: { objective?: string | null; deliverables?: string[] | null; timeline?: string | null } | null
  visits?: number
  margin?: string | null
}

const BUDGET_POINTS: Record<string, [number, string]> = {
  'over-1m': [30, 'Budget over PKR 1M'], '500k-1m': [26, 'Budget PKR 500K to 1M'], '250k-500k': [20, 'Budget PKR 250K to 500K'],
  '100k-250k': [12, 'Budget PKR 100K to 250K'], 'under-100k': [5, 'Budget under PKR 100K'],
}

/** 0-100 from fixed rules, so every score can be explained line by line. No AI involved. */
export function scoreLead(input: ScoreInput, now = new Date()): { score: number; factors: string[] } {
  let score = 0
  const factors: string[] = []
  const add = (points: number, reason: string) => {
    if (points <= 0) return
    score += points
    factors.push(`+${points} ${reason}`)
  }

  const budget = BUDGET_POINTS[input.budgetRange ?? '']
  if (budget) add(...budget)

  if (input.shootDate) {
    const days = Math.round((input.shootDate.getTime() - now.getTime()) / DAY_MS)
    if (days >= 0 && days <= 14) add(20, 'Shoot within two weeks')
    else if (days > 14 && days <= 45) add(16, 'Shoot within six weeks')
    else if (days > 45) add(8, 'Shoot date set')
  }

  add(input.phone ? 5 : 0, 'Left a phone number')
  add(input.company ? 4 : 0, 'Named a company')
  add((input.message?.length ?? 0) > 80 ? 6 : 0, 'Detailed notes')
  add(input.brief?.objective ? 5 : 0, 'Completed a brief')
  add(input.brief?.deliverables?.length ? 5 : 0, 'Listed deliverables')

  if ((input.visits ?? 0) > 1) add(Math.min(10, (input.visits! - 1) * 4), `Came back on ${input.visits} different days`)
  if (input.margin === 'high') add(15, 'High-margin service')
  else if (input.margin === 'normal') add(8, 'Standard-margin service')

  return { score: Math.min(100, score), factors }
}

export const HOT_LEAD = 65
