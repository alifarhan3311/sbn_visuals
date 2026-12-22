import { Client, Counter, Invoice, type Ref } from '../models/index.js'
import { karachiDay } from '../utils/dates.js'

interface Line { description: string; qty: number; unitPricePKR: number }

/** Totals are always computed here, never taken from the browser. */
export function totals(items: Line[], discountPKR = 0) {
  const lines = items.map((i) => ({ ...i, totalPKR: Math.round(i.qty * i.unitPricePKR) }))
  const subtotalPKR = lines.reduce((sum, i) => sum + i.totalPKR, 0)
  return { items: lines, subtotalPKR, discountPKR, totalPKR: Math.max(0, subtotalPKR - discountPKR) }
}

/** SBN-2026-014, numbered per year with no gaps from concurrent requests. */
export async function nextInvoiceNumber(now = new Date()): Promise<string> {
  const year = karachiDay(now).slice(0, 4)
  const counter = await Counter.findOneAndUpdate({ key: `invoice-${year}` }, { $inc: { value: 1 } }, { upsert: true, returnDocument: 'after' })
  return `SBN-${year}-${String(counter!.value).padStart(3, '0')}`
}

export async function recomputeBilled(clientId: Ref) {
  const invoices = await Invoice.find({ clientId, status: { $in: ['sent', 'partial', 'paid'] } }).select('totalPKR').lean()
  await Client.updateOne({ _id: clientId }, { totalBilled: invoices.reduce((sum, i) => sum + i.totalPKR, 0) })
}
