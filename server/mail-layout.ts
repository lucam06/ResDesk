// Gestaltung der Mails: aus einer kurzen Beschreibung entstehen HTML (Tabellen-Layout mit Inline-Styles,
// damit es in Outlook, Apple Mail und Gmail gleich aussieht) und eine Klartext-Fassung.
import { config } from './config.ts'

export interface MailContent {
  /** Überschrift in der Mail */
  title: string
  /** Anrede, z. B. „Hallo Anna,“ */
  greeting?: string
  /** Fließtext, je Eintrag ein Absatz */
  paragraphs?: string[]
  /** Anmeldecode, groß dargestellt */
  code?: string
  /** Kleine Tabelle, z. B. Platz / Datum */
  facts?: [label: string, value: string][]
  /** Aufzählung, z. B. mehrere Tage */
  items?: string[]
  /** Knopf mit Link (nur wenn APP_URL gesetzt ist) */
  button?: string
  /** Kleingedrucktes unter dem Inhalt */
  note?: string
}

export interface RenderedMail {
  text: string
  html: string
}

const FONT = "-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const COLORS = {
  page: '#f4f6f9',
  card: '#ffffff',
  soft: '#f2f4f7',
  border: '#e2e6ec',
  text: '#161b26',
  muted: '#5b6676',
  primary: '#2563eb',
  primarySoft: '#eaf1ff',
}

export const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Code in zwei Hälften teilen (12345678 → 1234 | 5678). Im HTML trennt sie nur ein Abstand und kein
 * Leerzeichen, damit beim Kopieren und Einfügen genau die 8 Ziffern landen.
 */
const splitCode = (code: string): [string, string] => [code.slice(0, 4), code.slice(4)]

export function renderMail(content: MailContent): RenderedMail {
  const link = config.appUrl ? `${config.appUrl}/` : null
  const button = content.button && link ? { label: content.button, url: link } : null
  return { text: renderText(content, button), html: renderHtml(content, button, link) }
}

function renderText(c: MailContent, button: { label: string; url: string } | null): string {
  const parts: string[] = []
  if (c.greeting) parts.push(c.greeting)
  if (c.paragraphs?.length) parts.push(c.paragraphs.join('\n\n'))
  if (c.code) parts.push(c.code)
  if (c.facts?.length) parts.push(c.facts.map(([label, value]) => `${label}: ${value}`).join('\n'))
  if (c.items?.length) parts.push(c.items.map((item) => `- ${item}`).join('\n'))
  if (button) parts.push(`${button.label}: ${button.url}`)
  if (c.note) parts.push(c.note)
  return parts.join('\n\n')
}

function renderHtml(c: MailContent, button: { label: string; url: string } | null, link: string | null): string {
  const p = (html: string, extra = '') =>
    `<p style="margin:0 0 16px;font-size:16px;line-height:1.55;color:${COLORS.text};${extra}">${html}</p>`

  const blocks: string[] = []
  blocks.push(
    `<h1 style="margin:0 0 20px;font-size:22px;line-height:1.3;font-weight:700;color:${COLORS.text};">${escapeHtml(c.title)}</h1>`,
  )
  if (c.greeting) blocks.push(p(escapeHtml(c.greeting)))
  for (const text of c.paragraphs ?? []) blocks.push(p(escapeHtml(text)))

  if (c.code) {
    const codeHalves = splitCode(escapeHtml(c.code))
    blocks.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 20px;"><tr>` +
        `<td align="center" style="background:${COLORS.primarySoft};border-radius:12px;padding:18px 12px;">` +
        `<span style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:4px;color:${COLORS.primary};">${codeHalves[0]}</span>` +
        `<span style="font-family:'SFMono-Regular',Menlo,Consolas,monospace;font-size:34px;font-weight:700;letter-spacing:4px;color:${COLORS.primary};margin-left:18px;">${codeHalves[1]}</span>` +
        `</td></tr></table>`,
    )
  }

  if (c.facts?.length) {
    const rows = c.facts
      .map(
        ([label, value], i) =>
          `<tr><td style="padding:10px 16px;font-size:14px;color:${COLORS.muted};white-space:nowrap;vertical-align:top;${i ? `border-top:1px solid ${COLORS.border};` : ''}">${escapeHtml(label)}</td>` +
          `<td style="padding:10px 16px;font-size:16px;font-weight:600;color:${COLORS.text};${i ? `border-top:1px solid ${COLORS.border};` : ''}">${escapeHtml(value)}</td></tr>`,
      )
      .join('')
    blocks.push(
      `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 20px;background:${COLORS.soft};border-radius:12px;">${rows}</table>`,
    )
  }

  if (c.items?.length) {
    const items = c.items
      .map((item) => `<li style="margin:0 0 6px;font-size:16px;line-height:1.5;color:${COLORS.text};">${escapeHtml(item)}</li>`)
      .join('')
    blocks.push(`<ul style="margin:0 0 20px;padding:0 0 0 22px;">${items}</ul>`)
  }

  if (button) {
    blocks.push(
      `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 8px;"><tr>` +
        `<td style="background:${COLORS.primary};border-radius:10px;">` +
        `<a href="${escapeHtml(button.url)}" style="display:inline-block;padding:12px 22px;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(button.label)}</a>` +
        `</td></tr></table>`,
    )
  }

  if (c.note) blocks.push(p(escapeHtml(c.note), `margin:24px 0 0;font-size:14px;color:${COLORS.muted};`))

  const preheader = escapeHtml(c.paragraphs?.[0] ?? c.title)
  const footerLink = link ? ` · <a href="${escapeHtml(link)}" style="color:${COLORS.muted};">${escapeHtml(link.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>` : ''

  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(c.title)}</title>
</head>
<body style="margin:0;padding:0;background:${COLORS.page};font-family:${FONT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page};">
<tr><td align="center" style="padding:28px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 4px 16px;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="32" height="32" align="center" style="background:${COLORS.primary};border-radius:9px;color:#ffffff;font-size:18px;font-weight:700;line-height:32px;">&#10003;</td>
<td style="padding-left:10px;font-size:19px;font-weight:700;color:${COLORS.text};">ResDesk</td>
</tr></table>
</td></tr>
<tr><td style="background:${COLORS.card};border:1px solid ${COLORS.border};border-radius:16px;padding:28px 28px 20px;font-family:${FONT};">
${blocks.join('\n')}
</td></tr>
<tr><td align="center" style="padding:16px 8px 0;font-size:13px;line-height:1.5;color:${COLORS.muted};">
Automatische Nachricht von ResDesk${footerLink}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}
