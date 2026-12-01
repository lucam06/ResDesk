// Gemeinsame Hilfen für die API-Tests.
// Jede Testdatei bekommt eine frisch migrierte Datenbank "resdesk_test" (auf demselben Server wie
// DATABASE_URL). Die App wird direkt aufgerufen (app.request), ohne Netzwerk-Port.
import { createHash, randomBytes } from 'node:crypto'
import postgres from 'postgres'

const base = new URL(process.env.DATABASE_URL ?? 'postgres://resdesk:resdesk@localhost:5432/resdesk')
const testUrl = new URL(base)
testUrl.pathname = '/resdesk_test'

// Vor dem Laden der Server-Module setzen: Test-Datenbank, keine echten Mails
process.env.DATABASE_URL = testUrl.toString()
delete process.env.SMTP_HOST
process.env.NODE_ENV = 'test'
// Absender-IP kommt in Tests aus X-Forwarded-For (siehe call), damit die Begrenzung pro IP greift
process.env.TRUST_PROXY = 'true'

async function resetDatabase() {
  const server = postgres(base.toString(), { onnotice: () => {} })
  try {
    await server.unsafe('create database resdesk_test')
  } catch (err) {
    if ((err as { code?: string }).code !== '42P04') throw err // 42P04 = existiert schon
  } finally {
    await server.end()
  }
  const db = postgres(testUrl.toString(), { onnotice: () => {} })
  await db.unsafe('drop schema public cascade; create schema public;')
  await db.end()
}

await resetDatabase()

const { app } = await import('../../server/app.ts')
const { sql } = await import('../../server/db.ts')
const { migrate } = await import('../../server/migrate.ts')
const { outbox } = await import('../../server/mail.ts')

// Sicherung: Hat eine Testdatei ein Server-Modul *vor* diesem Helfer importiert, wäre die
// Verbindung schon mit der normalen DATABASE_URL aufgebaut – dann sofort abbrechen, bevor
// irgendetwas geleert wird. (Server-Module in Tests daher nur nach diesem Helfer laden.)
const [{ db }] = await sql`select current_database() as db`
if (db !== 'resdesk_test') {
  await sql.end()
  throw new Error(
    `Tests sind mit der Datenbank "${db}" statt "resdesk_test" verbunden – abgebrochen. ` +
      'Server-Module erst nach test/api/helpers.ts importieren.',
  )
}

await migrate()

export { app, outbox, sql }

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex')

/** Mitglied anlegen und direkt anmelden. Liefert den Cookie-Header. */
export async function member(email: string, name: string, opts: { admin?: boolean } = {}) {
  await sql`
    insert into members (email, display_name, is_admin)
    values (${email}, ${name}, ${opts.admin ?? false})
    on conflict (email) do update set display_name = excluded.display_name, is_admin = excluded.is_admin`
  return session(email)
}

/** Zusätzliche Sitzung für ein bestehendes Mitglied */
export async function session(email: string) {
  const token = randomBytes(24).toString('base64url')
  await sql`
    insert into sessions (token_hash, email, expires_at)
    values (${sha256(token)}, ${email}, now() + interval '1 day')`
  return `resdesk_session=${token}`
}

export interface Response<T = any> {
  status: number
  data: T
  headers: Headers
  text: string
}

const randomIp = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`

/**
 * API aufrufen: call(cookie, 'POST', '/desk-bookings', {...}).
 * Jeder Aufruf kommt von einer zufälligen IP, außer `extra.ip` ist gesetzt.
 */
export async function call<T = any>(
  cookie: string | null,
  method: string,
  path: string,
  body?: unknown,
  extra: { ip?: string; headers?: Record<string, string> } = {},
): Promise<Response<T>> {
  const headers: Record<string, string> = { 'X-Forwarded-For': extra.ip ?? randomIp(), ...extra.headers }
  if (cookie) headers.Cookie = cookie
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await app.request(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let data: any = null
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  return { status: res.status, data, headers: res.headers, text }
}

/** Cookie aus einer Antwort (Set-Cookie) übernehmen */
export function cookieFrom(res: Response): string | null {
  const header = res.headers.get('set-cookie')
  const match = header?.match(/resdesk_session=([^;]+)/)
  return match ? `resdesk_session=${match[1]}` : null
}

// ---- Datumshilfen (Europe/Berlin) ----
export const todayBerlin = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())

export function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export const isWeekend = (iso: string) => [0, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay())

/** n-ter Werktag nach heute (1 = nächster Werktag) */
export function workday(n = 1) {
  let d = todayBerlin()
  for (let i = 0; i < n; ) {
    d = addDays(d, 1)
    if (!isWeekend(d)) i++
  }
  return d
}

/** Nächster Samstag */
export function saturday() {
  let d = addDays(todayBerlin(), 1)
  while (new Date(`${d}T12:00:00Z`).getUTCDay() !== 6) d = addDays(d, 1)
  return d
}

/** Zeitpunkt an einem Tag in Berliner Ortszeit als ISO-String */
export function at(day: string, hhmm: string) {
  // Offset für diesen Tag ermitteln (Sommer-/Winterzeit)
  const probe = new Date(`${day}T12:00:00Z`)
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', timeZoneName: 'longOffset' })
    .formatToParts(probe)
    .find((p) => p.type === 'timeZoneName')!
    .value.replace('GMT', '')
  return new Date(`${day}T${hhmm}:00${offset || '+00:00'}`).toISOString()
}

/** Buchungen, Serien, Codes zwischen Tests leeren (Mitglieder/Sitzungen bleiben) */
export async function clearBookings() {
  await sql`truncate desk_bookings, room_bookings, desk_series, login_codes restart identity cascade`
  outbox.length = 0
}
