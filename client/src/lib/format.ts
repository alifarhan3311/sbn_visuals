const pad = (n: number) => String(n).padStart(2, '0')

/** 14.3 at 24fps -> 00:00:14:07 */
export function timecode(seconds: number, fps = 24): string {
  const frames = Math.max(0, Math.floor(seconds * fps + 1e-6))
  const s = Math.floor(frames / fps)
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60, frames % fps].map(pad).join(':')
}

/** 84 -> 00:01:24, the form used on review comments */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(pad).join(':')
}

export const pkr = (amount: number) => `PKR ${Math.round(amount).toLocaleString('en-PK')}`

export const shortDate = (value: string | Date | null | undefined) =>
  value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'

export const dateTime = (value: string | Date | null | undefined) =>
  value ? new Date(value).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'
