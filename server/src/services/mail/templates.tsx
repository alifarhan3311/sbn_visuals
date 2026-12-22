import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'

const C = { ink: '#07080A', paper: '#EDEAE3', muted: '#5F666F', line: '#D9D5CB', accent: '#C92F00' }
const sans = "Archivo, Arial, Helvetica, sans-serif"
const mono = "'JetBrains Mono', Consolas, Menlo, monospace"

/** One layout for every email: tables and inline styles, because Outlook. */
function Layout({ preview, children }: { preview: string; children: ReactNode }) {
  return (
    <html lang="en">
      <head><meta charSet="utf-8" /><meta name="viewport" content="width=device-width" /></head>
      <body style={{ margin: 0, padding: 0, background: '#F4F2ED' }}>
        <div style={{ display: 'none', maxHeight: 0, overflow: 'hidden' }}>{preview}</div>
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0}><tbody><tr><td align="center" style={{ padding: 24 }}>
          <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ maxWidth: 560, background: '#FFFFFF', border: `1px solid ${C.line}` }}><tbody>
            <tr><td style={{ background: C.ink, color: C.paper, padding: '16px 24px', font: `700 13px/20px ${mono}` }}>SBN VISUALS</td></tr>
            <tr><td style={{ padding: 24, color: C.ink, font: `400 16px/24px ${sans}` }}>{children}</td></tr>
          </tbody></table>
        </td></tr></tbody></table>
      </body>
    </html>
  )
}

export interface MailContent {
  heading: string
  /** Plain paragraphs. Blank lines inside one are kept. */
  body: string[]
  rows?: [label: string, value: string | number | null | undefined][]
  action?: { label: string; url: string }
  footnote?: string
}

export function renderMail(content: MailContent): { html: string; text: string } {
  const rows = (content.rows ?? []).filter(([, value]) => value !== undefined && value !== null && value !== '')
  const html = renderToStaticMarkup(
    <Layout preview={content.body[0] ?? content.heading}>
      <h1 style={{ margin: '0 0 16px', font: `800 24px/28px ${sans}`, letterSpacing: '-0.02em' }}>{content.heading}</h1>
      {content.body.map((paragraph, i) => <p key={i} style={{ margin: '0 0 16px', whiteSpace: 'pre-line' }}>{paragraph}</p>)}
      {rows.length > 0 && (
        <table role="presentation" width="100%" cellPadding={0} cellSpacing={0} style={{ margin: '8px 0 24px' }}><tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <td style={{ padding: '8px 16px 8px 0', borderTop: `1px solid ${C.line}`, color: C.muted, font: `400 12px/20px ${mono}`, verticalAlign: 'top', width: 130 }}>{label}</td>
              <td style={{ padding: '8px 0', borderTop: `1px solid ${C.line}`, font: `400 14px/20px ${mono}`, whiteSpace: 'pre-line' }}>{value}</td>
            </tr>
          ))}
        </tbody></table>
      )}
      {content.action && (
        <p style={{ margin: '0 0 24px' }}>
          <a href={content.action.url} style={{ display: 'inline-block', background: C.accent, color: '#FFFFFF', padding: '12px 24px', textDecoration: 'none', font: `700 14px/20px ${mono}` }}>{content.action.label}</a>
        </p>
      )}
      {content.footnote && <p style={{ margin: 0, color: C.muted, fontSize: 14, lineHeight: '20px' }}>{content.footnote}</p>}
    </Layout>,
  )
  const text = [
    content.heading, ...content.body, rows.map(([l, v]) => `${l}: ${v}`).join('\n'),
    content.action && `${content.action.label}: ${content.action.url}`, content.footnote,
  ].filter(Boolean).join('\n\n')
  return { html: `<!DOCTYPE html>${html}`, text }
}
