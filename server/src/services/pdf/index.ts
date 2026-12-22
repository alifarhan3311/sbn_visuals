import PDFDocument from 'pdfkit'
import { formatDay, pkr } from '../../utils/dates.js'

type Doc = InstanceType<typeof PDFDocument>
const INK = '#07080A'
const MUTED = '#5F666F'
const LINE = '#D9D5CB'

/** The built-in PDF fonts only cover Latin-1; anything else would print as noise. */
const latin = (s: unknown) => String(s ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x09\x0A\x0D\x20-\xFF]/g, '')

function render(title: string, draw: (doc: Doc) => void): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: latin(title), Author: 'SBN Visuals' } })
    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c)).on('end', () => resolve(Buffer.concat(chunks))).on('error', reject)
    draw(doc)
    doc.end()
  })
}

interface Brand { brandName?: string | null; address?: string | null; phone?: string | null; email?: string | null }

function header(doc: Doc, brand: Brand, title: string) {
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(latin(brand.brandName ?? 'SBN Visuals'), 48, 48, { width: 260 })
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(latin([brand.address, brand.phone, brand.email].filter(Boolean).join('\n')), { width: 260 })
  const left = doc.y
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(20).text(latin(title), 300, 48, { width: 247, align: 'right' })
  doc.y = Math.max(left, doc.y) + 24
  doc.x = 48
}
const rule = (doc: Doc) => doc.moveTo(48, doc.y).lineTo(547, doc.y).strokeColor(LINE).lineWidth(1).stroke()

export interface InvoicePdf {
  number: string; issuedAt?: Date | null; dueAt?: Date | null; status?: string | null
  items: { description?: string | null; qty?: number | null; unitPricePKR?: number | null; totalPKR?: number | null }[]
  subtotalPKR: number; discountPKR: number; totalPKR: number; advancePercent: number; advancePaidPKR: number; paymentNote?: string | null
}

export function invoicePdf(invoice: InvoicePdf, client: { name: string; company?: string | null; email: string }, brand: Brand) {
  return render(`Invoice ${invoice.number}`, (doc) => {
    header(doc, brand, `Invoice\n${invoice.number}`)
    const top = doc.y
    doc.font('Helvetica-Bold').fontSize(10).text('Billed to', 48, top)
    doc.font('Helvetica').text(latin([client.name, client.company, client.email].filter(Boolean).join('\n')), { width: 240 })
    const bottom = doc.y
    doc.text(`Issued: ${formatDay(invoice.issuedAt)}\nDue: ${formatDay(invoice.dueAt)}\nStatus: ${invoice.status}`, 300, top, { width: 247, align: 'right' })
    doc.y = Math.max(bottom, doc.y) + 24

    const row = (cells: string[], bold = false) => {
      if (doc.y > 720) doc.addPage()
      const y = doc.y + 8
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).fillColor(INK)
      doc.text(latin(cells[1]), 310, y, { width: 40, align: 'right' }).text(latin(cells[2]), 355, y, { width: 90, align: 'right' }).text(latin(cells[3]), 450, y, { width: 97, align: 'right' })
      doc.text(latin(cells[0]), 48, y, { width: 255 })
      doc.y += 8
      rule(doc)
    }
    row(['Description', 'Qty', 'Unit', 'Total'], true)
    for (const item of invoice.items) row([item.description ?? '', String(item.qty ?? 0), pkr(item.unitPricePKR ?? 0), pkr(item.totalPKR ?? 0)])
    doc.y += 12
    const sum = (label: string, amount: number, bold = false) => {
      const y = doc.y
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).text(label, 300, y, { width: 145, align: 'right' }).text(pkr(amount), 450, y, { width: 97, align: 'right' })
      doc.y = y + 18
    }
    sum('Subtotal', invoice.subtotalPKR)
    if (invoice.discountPKR) sum('Discount', -invoice.discountPKR)
    sum('Total', invoice.totalPKR, true)
    if (invoice.advancePercent) sum(`Advance (${invoice.advancePercent}%)`, (invoice.totalPKR * invoice.advancePercent) / 100)
    if (invoice.advancePaidPKR) { sum('Paid so far', -invoice.advancePaidPKR); sum('Balance', invoice.totalPKR - invoice.advancePaidPKR, true) }
    if (invoice.paymentNote) {
      doc.moveDown(2).font('Helvetica-Bold').fontSize(10).text('How to pay', 48)
      doc.font('Helvetica').text(latin(invoice.paymentNote), { width: 499 })
    }
  })
}

/** Plain text with simple headings (lines starting with #) and bullets, for call sheets and treatments. */
export function textPdf(title: string, body: string, brand: Brand) {
  return render(title, (doc) => {
    header(doc, brand, title)
    for (const raw of latin(body).split('\n')) {
      const line = raw.replace(/\*\*/g, '').trimEnd()
      if (/^#+\s/.test(line)) doc.moveDown(0.6).font('Helvetica-Bold').fontSize(13).fillColor(INK).text(line.replace(/^#+\s*/, '')).moveDown(0.2)
      else if (!line.trim()) doc.moveDown(0.5)
      else doc.font('Helvetica').fontSize(10.5).fillColor(INK).text(line.replace(/^\s*[-*]\s+/, '-  '), { width: 499, lineGap: 2 })
    }
  })
}
