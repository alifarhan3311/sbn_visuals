import { Package } from '../../models/index.js'
import { pkr } from '../../utils/dates.js'

/**
 * Money rules. Every figure starts from a price in the database; the model never supplies one.
 * The percentages below are the only assumptions, and an admin approves the result before a client sees it.
 */
const EXTRA_LOCATION = 0.15
const RUSH = 0.2
const EXTRA_DELIVERABLE = 0.08
const SPREAD = { high: 1.2, medium: 1.35, low: 1.6 }

export interface Scope {
  packageTier?: number | null
  serviceSlug?: string | null
  locationCount?: number | null
  deliverables?: string[] | null
  shootDate?: Date | null
  addOnNames?: string[]
  text?: string
}

export async function activePackages() {
  return Package.find({ isActive: true }).sort({ tier: 1, order: 1 }).lean()
}
type Pkg = Awaited<ReturnType<typeof activePackages>>[number]

/** Smallest package that covers the scope. */
export function suggestTier(packages: Pkg[], scope: Scope): Pkg | undefined {
  const locations = scope.locationCount ?? 1
  const outputs = scope.deliverables?.length ?? 1
  const wanted = Math.max(locations > 3 || outputs > 6 ? 3 : locations > 1 || outputs > 2 ? 2 : 1)
  return packages.find((p) => p.tier >= wanted) ?? packages.at(-1)
}

export function packageNudge(packages: Pkg[], scope: Scope): { from: string; to: string; tier: number; reason: string } | null {
  const chosen = packages.find((p) => p.tier === scope.packageTier)
  const fit = suggestTier(packages, scope)
  if (!chosen || !fit || fit.tier <= chosen.tier) return null
  const locations = scope.locationCount ?? 1
  const included = chosen.locationsIncluded ?? 1
  const reason = locations > included
    ? `${locations} locations; ${chosen.name} includes ${included}`
    : `${scope.deliverables?.length ?? 0} deliverables is more than ${chosen.name} is built for`
  return { from: chosen.name, to: fit.name, tier: fit.tier, reason }
}

export async function estimate(scope: Scope, now = new Date()) {
  const packages = await activePackages()
  const base = packages.find((p) => p.tier === scope.packageTier) ?? suggestTier(packages, scope)
  if (!base) return null
  const parts = [`${base.name} starts at ${pkr(base.startingPricePKR)}`]
  let min = base.startingPricePKR
  const add = (amount: number, reason: string) => {
    min += amount
    parts.push(`${reason} (+${pkr(amount)})`)
  }

  const extraLocations = Math.max(0, (scope.locationCount ?? 1) - (base.locationsIncluded ?? 1))
  if (extraLocations) add(base.startingPricePKR * EXTRA_LOCATION * extraLocations, `${extraLocations} more location${extraLocations > 1 ? 's' : ''} than included`)
  const extraOutputs = Math.max(0, (scope.deliverables?.length ?? 0) - base.tier * 2)
  if (extraOutputs) add(base.startingPricePKR * EXTRA_DELIVERABLE * extraOutputs, `${extraOutputs} extra deliverable${extraOutputs > 1 ? 's' : ''}`)
  const days = scope.shootDate ? (scope.shootDate.getTime() - now.getTime()) / 86_400_000 : null
  if (days !== null && days < 7) add(base.startingPricePKR * RUSH, 'Shoot in under a week')
  for (const name of scope.addOnNames ?? []) {
    const addOn = packages.flatMap((p) => p.addOns).find((a) => a.name === name)
    if (addOn?.pricePKR) add(addOn.pricePKR, addOn.name ?? 'Add-on')
  }

  const known = [scope.packageTier, scope.deliverables?.length, scope.shootDate, scope.locationCount].filter(Boolean).length
  const confidence = known >= 4 ? 'high' : known >= 2 ? 'medium' : 'low'
  const round = (n: number) => Math.round(n / 5000) * 5000
  const placeholder = base.isPlaceholderPricing ? ' Based on placeholder pricing.' : ''
  return {
    minPKR: round(min), maxPKR: round(min * SPREAD[confidence]), confidence: confidence as 'low' | 'medium' | 'high',
    rationale: `${parts.join('. ')}.${placeholder}`, approvedByAdmin: false,
  }
}

const WORDS: [RegExp, RegExp][] = [
  [/vertical|reel|tiktok|instagram|social|9:16/i, /vertical|reel|social/i],
  [/drone|aerial|outdoor|location|real estate/i, /drone|aerial/i],
  [/urdu|subtitle|caption|language|interview|podcast|talk/i, /subtitle|caption/i],
  [/launch|rush|urgent|asap|jaldi|event/i, /rush|same|express/i],
  [/photo|still|catalog|product/i, /photo|still/i],
]

/** 2-4 add-ons with database prices. Rule-based; the AI layer may only reword the reasons. */
export function recommendAddOns(packages: Pkg[], scope: Scope) {
  const seen = new Map<string, { name: string; pricePKR: number; reason: string; rank: number }>()
  const text = [scope.text, scope.serviceSlug, ...(scope.deliverables ?? [])].join(' ')
  for (const addOn of packages.flatMap((p) => p.addOns)) {
    if (!addOn.name || !addOn.pricePKR || seen.has(addOn.name)) continue
    const forService = scope.serviceSlug && addOn.serviceSlugs?.includes(scope.serviceSlug)
    const mentioned = WORDS.some(([need, offer]) => need.test(text) && offer.test(addOn.name!))
    seen.set(addOn.name, { name: addOn.name, pricePKR: addOn.pricePKR, reason: addOn.description ?? '', rank: (mentioned ? 2 : 0) + (forService ? 1 : 0) })
  }
  const all = [...seen.values()].sort((a, b) => b.rank - a.rank)
  const relevant = all.filter((a) => a.rank > 0)
  return (relevant.length >= 2 ? relevant : all).slice(0, relevant.length >= 2 ? 4 : 2).map(({ rank: _rank, ...rest }) => rest)
}
