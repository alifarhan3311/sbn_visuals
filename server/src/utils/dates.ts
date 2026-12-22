/** The studio runs on Karachi time (UTC+5, no daylight saving). */
const OFFSET_MS = 5 * 60 * 60 * 1000
export const DAY_MS = 24 * 60 * 60 * 1000

/** Date -> 'YYYY-MM-DD' in Karachi. */
export const karachiDay = (date: Date) => new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10)

/** Every Karachi day touched by a booking, inclusive. */
export function daysBetween(start: Date, end: Date): string[] {
  const days: string[] = []
  const last = karachiDay(end)
  for (let t = start.getTime(); karachiDay(new Date(t)) <= last && days.length < 400; t += DAY_MS) days.push(karachiDay(new Date(t)))
  return days
}

export const formatDay = (date: Date | null | undefined) =>
  date ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Karachi' }) : 'not set'

export const pkr = (amount: number) => `PKR ${Math.round(amount).toLocaleString('en-US')}`
