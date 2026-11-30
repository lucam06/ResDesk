import nodemailer from 'nodemailer'
import { config } from './config.ts'

const transport = config.smtp
  ? nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    })
  : null

if (!transport) {
  console.warn('SMTP_HOST ist nicht gesetzt: Mails werden nur ins Log geschrieben.')
}

export interface Mail {
  to: string
  subject: string
  text: string
  /** Kalenderdatei als Anhang */
  ics?: string
}

/** Ohne SMTP landen Mails hier (die letzten 50) – für Entwicklung und Tests. */
export const outbox: Mail[] = []

async function deliver(mail: Mail): Promise<void> {
  if (!transport) {
    outbox.push(mail)
    if (outbox.length > 50) outbox.shift()
    console.log(`[ohne SMTP] Mail an ${mail.to}: ${mail.subject}`)
    return
  }
  await transport.sendMail({
    from: config.mailFrom,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    attachments: mail.ics
      ? [
          {
            filename: 'resdesk.ics',
            content: mail.ics,
            contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
          },
        ]
      : undefined,
  })
}

/** Login-Code senden. Fehler werden weitergereicht (der Code muss ankommen). */
export async function sendLoginCode(email: string, code: string): Promise<void> {
  if (!transport) console.log(`[ohne SMTP] Login-Code für ${email}: ${code}`)
  await deliver({
    to: email,
    subject: `Dein ResDesk-Code: ${code}`,
    text: `Dein Anmeldecode für ResDesk lautet:\n\n${code}\n\nEr ist 10 Minuten gültig.`,
  })
}

/** Hinweis-Mail (Bestätigung, Benachrichtigung). Fehler werden nur geloggt. */
export async function sendMail(mail: Mail): Promise<void> {
  try {
    await deliver(mail)
  } catch (err) {
    console.error('Mailversand fehlgeschlagen:', err)
  }
}

/** Buchungsbestätigung (optional mit Kalenderdatei) */
export function sendBookingMail(to: string, subject: string, text: string, ics?: string) {
  return sendMail({ to, subject, text, ics })
}
