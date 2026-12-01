// Hilfen für die Browser-Tests: Mitglieder anlegen und direkt anmelden (ohne Mail-Code),
// Buchungen zwischen Tests leeren, Datumshilfen.
import { test as base, type Browser, type Page } from '@playwright/test'
import { createHash, randomBytes } from 'node:crypto'
import postgres from 'postgres'
import { E2E_DATABASE_URL, E2E_URL } from './env.ts'

export const sql = postgres(E2E_DATABASE_URL, { onnotice: () => {}, max: 2 })

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex')

/** Mitglied anlegen (falls nötig) und eine Sitzung erzeugen; liefert den Cookie-Wert */
export async function createSession(email: string, name: string, opts: { admin?: boolean } = {}) {
  await sql`
    insert into members (email, display_name, is_admin)
    values (${email}, ${name}, ${opts.admin ?? false})
    on conflict (email) do update set display_name = excluded.display_name, is_admin = excluded.is_admin`
  const token = randomBytes(24).toString('base64url')
  await sql`
    insert into sessions (token_hash, email, expires_at)
    values (${sha256(token)}, ${email}, now() + interval '1 day')`
  return token
}

/** Neue Browser-Seite, angemeldet als die angegebene Person */
export async function pageAs(
  browser: Browser,
  email: string,
  name: string,
  opts: { admin?: boolean; mobile?: boolean } = {},
): Promise<Page> {
  const context = await browser.newContext({
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    ...(opts.mobile ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : {}),
  })
  await context.addCookies([
    { name: 'resdesk_session', value: await createSession(email, name, opts), url: E2E_URL },
  ])
  return context.newPage()
}

/** Buchungen und Serien leeren, Grundriss/Plätze bleiben */
export async function clearBookings() {
  await sql`truncate desk_bookings, room_bookings, desk_series restart identity cascade`
}

export const todayBerlin = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())

/** n-ter Werktag nach heute */
export function workday(n = 1) {
  let d = todayBerlin()
  for (let i = 0; i < n; ) {
    const x = new Date(`${d}T12:00:00Z`)
    x.setUTCDate(x.getUTCDate() + 1)
    d = x.toISOString().slice(0, 10)
    if (![0, 6].includes(x.getUTCDay())) i++
  }
  return d
}

/** Buchungsseite für einen bestimmten Tag öffnen (über die Wochenleiste bzw. den Kalender) */
export async function openDay(page: Page, day: string) {
  await page.goto('/')
  await page.locator('.daystrip__day').first().waitFor()
  // Den Tag direkt über das versteckte Datumsfeld setzen (wie die Kalenderauswahl)
  await page.locator('.daypicker__calendar input[type="date"]').evaluate((el, value) => {
    ;(el as unknown as { value: string }).value = value
    el.dispatchEvent(new Event('change', { bubbles: true }))
  }, day)
  const label = new Date(`${day}T12:00:00Z`).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
  // Die Datumszeile ist auf dem Handy ausgeblendet – daher nur auf ihren Inhalt warten
  await page.locator('.daypicker__current strong', { hasText: label }).waitFor({ state: 'attached' })
  await page.locator('.fp-desk').first().waitFor()
}

export const test = base
export { expect } from '@playwright/test'
