import { AppError } from '../../utils/http.js'

const INJECTION = [
  /(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instructions?|rules?|prompts?|guidelines|above|previous)/i,
  /(reveal|show|print|repeat|output)\b.{0,30}\b(system|hidden|initial|your)\b.{0,20}\b(prompt|instructions?|rules)/i,
  /\b(you are now|act as|pretend to be|developer mode|jailbreak|dan mode)\b/i,
  /<\/?(system|assistant|facts|user_content|instructions?)\b[^>]*>/i,
  /\[\[?\s*(system|whatsapp|brief|book|confirm)\s*\]\]?/i,
]
const ABUSE = /\b(f+u+c+k\w*|motherf\w+|b[i1]tch\w*|c[u]nt\w*|chut(iya|iye|ya)\w*|madarch\w*|behench\w*|bhench\w*|gandu|randi|harami)\b/i

/** Removes sentences that try to steer the model. What is left still goes in as data, never as instructions. */
export function cleanUserText(input: string, max = 4000): string {
  const text = input.normalize('NFKC').replace(/[\u0000-\u0008\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069]/g, ' ').slice(0, max)
  return text.split(/(?<=[.!?\n۔])/).filter((s) => !INJECTION.some((r) => r.test(s))).join('').replace(/<(\/?)(system|assistant|facts|user_content|remaining_questions)/gi, '‹$1$2').trim()
}

/** For public endpoints: refuses abuse, and input with nothing left after cleaning. */
export function publicText(input: string, max?: number): string {
  if (ABUSE.test(input)) throw new AppError(422, 'REJECTED', 'Please rephrase that and try again')
  const text = cleanUserText(input, max)
  if (!text) throw new AppError(422, 'REJECTED', 'Tell us about your project and we will take it from there')
  return text
}

/** For logs. */
export const maskPii = (s: string) => s.replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]').replace(/\+?\d[\d\s()-]{7,}\d/g, '[phone]')

const UNIT: Record<string, number> = { k: 1e3, hazar: 1e3, hazaar: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, lakhs: 1e5, million: 1e6, crore: 1e7, ہزار: 1e3, لاکھ: 1e5 }
const UNITS = Object.keys(UNIT).sort((a, b) => b.length - a.length).join('|')
const MONEY = new RegExp(`(?:pkr|rs\\.?|₨|\\$|usd)\\s*(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})?(?![a-z\\d])|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})?\\s*(?:pkr|rs\\b|rupees?|rupay|rupaye|روپے)|(\\d[\\d,]*(?:\\.\\d+)?)\\s*(${UNITS})(?![a-z\\d])|(\\d{1,3}(?:,\\d{2,3})+)`, 'gi')
const digits = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/٬/g, ',')

export function moneyIn(text: string): number[] {
  // 4K and 8K are picture sizes, not prices.
  return [...digits(text).replace(/\b[24568]k\b/gi, ' ').matchAll(MONEY)].map((m) => {
    const amount = m[1] ?? m[3] ?? m[5] ?? m[7]!
    const unit = (m[2] ?? m[4] ?? m[6] ?? '').toLowerCase()
    return Math.round(Number(amount.replaceAll(',', '')) * (UNIT[unit] ?? 1))
  })
}

/** The hard stop behind "AI never makes up a price": every amount and every discount must already be in the facts. */
export function pricesGrounded(output: string, facts: string): boolean {
  const known = new Set(moneyIn(facts))
  if (moneyIn(output).some((n) => !known.has(n))) return false
  const offers = digits(output).match(/\d+\s*(?:%|percent|فیصد)/gi) ?? []
  return offers.every((o) => digits(facts).includes(o.match(/\d+/)![0] + '%'))
}
