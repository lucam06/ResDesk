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
  console.warn('SMTP_HOST ist nicht gesetzt: Login-Codes werden nur ins Log geschrieben.')
}

export async function sendLoginCode(email: string, code: string): Promise<void> {
  if (!transport) {
    console.log(`[ohne SMTP] Login-Code für ${email}: ${code}`)
    return
  }
  await transport.sendMail({
    from: config.mailFrom,
    to: email,
    subject: `Dein ResDesk-Code: ${code}`,
    text: `Dein Anmeldecode für ResDesk lautet:\n\n${code}\n\nEr ist 10 Minuten gültig.`,
  })
}

/** Buchungsbestätigung (optional mit Kalenderdatei). Fehler werden nur geloggt. */
export async function sendBookingMail(
  email: string,
  subject: string,
  text: string,
  ics?: string,
): Promise<void> {
  try {
    if (!transport) {
      console.log(`[ohne SMTP] Mail an ${email}: ${subject}`)
      return
    }
    await transport.sendMail({
      from: config.mailFrom,
      to: email,
      subject,
      text,
      attachments: ics
        ? [{ filename: 'resdesk.ics', content: ics, contentType: 'text/calendar; charset=utf-8; method=PUBLISH' }]
        : undefined,
    })
  } catch (err) {
    console.error('Bestätigungsmail fehlgeschlagen:', err)
  }
}
