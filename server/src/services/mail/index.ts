import nodemailer from 'nodemailer'
import { env } from '../../config/env.js'
import { getSettings, MailLog } from '../../models/index.js'
import { renderMail, type MailContent } from './templates.js'

const smtp = env.SMTP_URL ? nodemailer.createTransport(env.SMTP_URL) : null

async function deliver(message: { to: string; subject: string; html: string; text: string; replyTo?: string; attachments?: Attachment[] }) {
  if (env.RESEND_API_KEY) {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({
        from: env.MAIL_FROM, to: [message.to], subject: message.subject, html: message.html, text: message.text, reply_to: message.replyTo,
        attachments: message.attachments?.map((a) => ({ filename: a.filename, content: a.content.toString('base64') })),
      }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`)
    return 'sent' as const
  }
  if (smtp) {
    await smtp.sendMail({ from: env.MAIL_FROM, ...message })
    return 'sent' as const
  }
  return 'logged' as const
}

interface Attachment { filename: string; content: Buffer }
interface Mail extends MailContent {
  to: string
  subject: string
  template: string
  replyTo?: string
  attachments?: Attachment[]
}

/** Never throws: a mail outage must not lose a lead. Failures are recorded in the mail log. */
export async function sendMail({ to, subject, template, replyTo, attachments, ...content }: Mail): Promise<'sent' | 'logged' | 'failed'> {
  const { html, text } = renderMail(content)
  let status: 'sent' | 'logged' | 'failed'
  let error: string | undefined
  try {
    status = await deliver({ to, subject, html, text, replyTo, attachments })
  } catch (e) {
    status = 'failed'
    error = (e as Error).message
    console.error(`[mail] ${template}: ${error}`)
  }
  if (status === 'logged' && !env.isProduction) console.log(`[mail] no provider; logged "${subject}"`)
  await MailLog.create({ to, subject, template, status, error, html: status === 'logged' && !env.isProduction ? html : undefined }).catch((e) =>
    console.error('[mail] could not write the log', e),
  )
  return status
}

export async function notifyOwner(mail: Omit<Mail, 'to'>) {
  const to = env.OWNER_NOTIFY_EMAIL ?? (await getSettings()).email
  if (to) await sendMail({ ...mail, to })
}

export async function telegram(message: string) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ chat_id: env.TELEGRAM_CHAT_ID, text: message }),
    })
    if (!res.ok) console.error(`[telegram] ${res.status}`)
  } catch {
    // The token is part of the URL, so the error itself is not logged.
    console.error('[telegram] request failed')
  }
}
