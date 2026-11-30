function required(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Umgebungsvariable ${name} fehlt (siehe .env.example).`)
  return value
}

const isProduction = process.env.NODE_ENV === 'production'

export const config = {
  isProduction,
  port: Number(process.env.PORT ?? 3000),
  databaseUrl: required('DATABASE_URL'),

  /** Ohne SMTP_HOST werden Login-Codes nur ins Log geschrieben (für Entwicklung/Test). */
  smtp: process.env.SMTP_HOST
    ? {
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        secure: process.env.SMTP_SECURE === 'true',
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      }
    : null,
  mailFrom: process.env.MAIL_FROM ?? 'ResDesk <resdesk@localhost>',

  /** Öffentliche Adresse von ResDesk (z. B. https://resdesk.firma.de) – für Links in Mails */
  appUrl: process.env.APP_URL?.replace(/\/+$/, '') || null,

  /** Cookie nur über HTTPS senden. In Produktion Standard, abschaltbar mit COOKIE_SECURE=false. */
  cookieSecure: isProduction && process.env.COOKIE_SECURE !== 'false',

  /**
   * Läuft ResDesk hinter einem Reverse Proxy, liefert dieser die echte Client-Adresse in
   * X-Forwarded-For (bzw. den Hostnamen in X-Forwarded-Host). Nur dann auf true setzen –
   * sonst könnten Clients ihre Adresse selbst vorgeben.
   */
  trustProxy: process.env.TRUST_PROXY === 'true',
}
