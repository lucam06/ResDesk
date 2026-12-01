// Login per Einmal-Code an die Firmen-E-Mail – oder optional per Passwort.
// Ein Code statt eines Links, weil Microsoft Defender "Safe Links" Links in Mails vorab aufruft
// und sie damit entwerten würde.
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto'
import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { config } from './config.ts'
import { sql } from './db.ts'
import { readJson } from './http.ts'
import { sendLoginCode } from './mail.ts'
import { DUMMY_HASH, hashPassword, passwordProblem, verifyPassword } from './password.ts'
import { keyLimiter, rateLimit } from './security.ts'

const SESSION_COOKIE = 'resdesk_session'
const SESSION_DAYS = 30
const CODE_MINUTES = 10
const CODE_RESEND_SECONDS = 60
const MAX_ATTEMPTS = 5
const PASSWORD_MAX_FAILS = 5 // danach ist die Passwort-Anmeldung kurz gesperrt
const PASSWORD_LOCK_MINUTES = 15
const CODE_MAILS_PER_HOUR = 5 // pro Adresse, egal von welcher IP: gegen Mail-Fluten an Mitglieder

/** Gesendete Code-Mails pro Adresse (öffentlich, damit Tests den Zähler zurücksetzen können) */
export const codeMailLimiter = keyLimiter(CODE_MAILS_PER_HOUR, 60)

export interface Member {
  email: string
  display_name: string
  is_admin: boolean
  favorite_desk: string | null
  email_confirmations: boolean
  has_password: boolean
}

/** Spalten eines Mitglieds (Tabellenalias m) – gleich für Middleware und /me */
export const MEMBER_COLUMNS = sql`
  m.email, m.display_name, m.is_admin, m.favorite_desk, m.email_confirmations,
  m.password_hash is not null as has_password`

export type AuthEnv = { Variables: { member: Member } }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')

function sameHash(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'))
}

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  return /^[^@\s]+@[^@\s]+$/.test(email) && email.length <= 254 ? email : null
}

/** Nur angemeldete Mitglieder. Wer aus `members` entfernt wird, verliert sofort den Zugang. */
export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token) return c.json({ error: 'Nicht angemeldet.' }, 401)

  const [member] = await sql<Member[]>`
    select ${MEMBER_COLUMNS}
    from sessions s
    join members m on m.email = s.email
    where s.token_hash = ${sha256(token)} and s.expires_at > now()`
  if (!member) return c.json({ error: 'Nicht angemeldet.' }, 401)

  c.set('member', member)
  await next()
})

/** Nur für Admins (nach requireAuth verwenden). */
export const requireAdmin = createMiddleware<AuthEnv>(async (c, next) => {
  if (!c.get('member').is_admin) return c.json({ error: 'Nur für Admins.' }, 403)
  await next()
})

/** Neue Sitzung anlegen und als Cookie setzen */
async function startSession(c: Context, email: string) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000)
  await sql`
    insert into sessions (token_hash, email, expires_at)
    values (${sha256(token)}, ${email}, ${expiresAt})`

  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: config.cookieSecure,
    path: '/',
    maxAge: SESSION_DAYS * 86_400,
  })
}

/** Alle Sitzungen außer der aktuellen beenden (z. B. nach einer Passwortänderung) */
async function endOtherSessions(c: Context, email: string) {
  const token = getCookie(c, SESSION_COOKIE) ?? ''
  await sql`delete from sessions where email = ${email} and token_hash <> ${sha256(token)}`
}

export const auth = new Hono<AuthEnv>()

// Begrenzung pro Absender (zusätzlich zu den Grenzen pro Konto): gegen Mail-Fluten an Mitglieder
// und gegen Durchprobieren über viele Konten hinweg.
auth.post('/request-code', rateLimit('Code anfordern', 10, 15), async (c) => {
  const email = normalizeEmail((await readJson(c.req)).email)
  if (!email) return c.json({ error: 'Bitte eine gültige E-Mail-Adresse angeben.' }, 400)

  const [isMember] = await sql`select 1 from members where email = ${email}`
  if (isMember) {
    const [recent] = await sql`
      select 1 from login_codes
      where email = ${email}
        and created_at > now() - make_interval(secs => ${CODE_RESEND_SECONDS})`
    if (!recent && codeMailLimiter.hit(email)) {
      const code = String(randomInt(0, 100_000_000)).padStart(8, '0')
      const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000)
      await sql`
        insert into login_codes (email, code_hash, expires_at)
        values (${email}, ${sha256(code)}, ${expiresAt})
        on conflict (email) do update
          set code_hash = excluded.code_hash,
              expires_at = excluded.expires_at,
              attempts = 0,
              created_at = now()`
      await sendLoginCode(email, code)
    }
  }

  // Immer dieselbe Antwort, damit sich nicht ausprobieren lässt, wer Mitglied ist.
  return c.json({ ok: true })
})

auth.post('/verify', rateLimit('Code prüfen', 30, 15), async (c) => {
  const body = await readJson(c.req)
  const email = normalizeEmail(body.email)
  // Leerzeichen entfernen: beim Kopieren aus der Mail kann eines mitkommen
  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : ''
  const invalid = () => c.json({ error: 'Der Code ist ungültig oder abgelaufen.' }, 400)
  if (!email || !/^\d{8}$/.test(code)) return invalid()

  // Versuch zählen, bevor verglichen wird: begrenzt Durchprobieren auf MAX_ATTEMPTS pro Code.
  const [row] = await sql<{ code_hash: string }[]>`
    update login_codes set attempts = attempts + 1
    where email = ${email} and expires_at > now() and attempts < ${MAX_ATTEMPTS}
    returning code_hash`
  if (!row || !sameHash(row.code_hash, sha256(code))) return invalid()

  await sql`delete from login_codes where email = ${email}`
  await startSession(c, email)
  return c.json({ ok: true })
})

/** Anmeldung per Passwort (nur wer eins festgelegt hat) */
auth.post('/login', rateLimit('Passwort-Anmeldung', 30, 15), async (c) => {
  const body = await readJson(c.req)
  const email = normalizeEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''
  const invalid = () => c.json({ error: 'E-Mail oder Passwort ist falsch.' }, 400)

  const [row] = email
    ? await sql<{ password_hash: string | null; locked: boolean }[]>`
        select password_hash, coalesce(login_locked_until > now(), false) as locked
        from members where email = ${email}`
    : []

  // Immer einen Hash prüfen, damit die Antwortzeit nichts über das Konto verrät.
  const ok = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH)
  if (!email || !row?.password_hash) return invalid()
  if (row.locked) {
    return c.json(
      {
        error: `Zu viele Fehlversuche. Bitte in ${PASSWORD_LOCK_MINUTES} Minuten erneut versuchen oder per Code anmelden.`,
      },
      429,
    )
  }
  if (!ok) {
    // Nach einer abgelaufenen Sperre beginnt die Zählung neu (rechts stehen die alten Werte).
    await sql`
      update members set
        failed_logins = case when login_locked_until <= now() then 1 else failed_logins + 1 end,
        login_locked_until = case
          when (case when login_locked_until <= now() then 1 else failed_logins + 1 end) >= ${PASSWORD_MAX_FAILS}
          then now() + make_interval(mins => ${PASSWORD_LOCK_MINUTES})
        end
      where email = ${email}`
    return invalid()
  }
  await sql`update members set failed_logins = 0, login_locked_until = null where email = ${email}`
  await startSession(c, email)
  return c.json({ ok: true })
})

/** Passwort festlegen oder ändern. Ist schon eins gesetzt, muss das aktuelle angegeben werden. */
auth.put('/password', requireAuth, async (c) => {
  const body = await readJson(c.req)
  const problem = passwordProblem(body.password)
  if (problem) return c.json({ error: problem }, 400)
  const email = c.get('member').email

  const [row] = await sql<{ password_hash: string | null }[]>`
    select password_hash from members where email = ${email}`
  if (row?.password_hash) {
    const current = typeof body.currentPassword === 'string' ? body.currentPassword : ''
    if (!(await verifyPassword(current, row.password_hash))) {
      return c.json({ error: 'Das aktuelle Passwort ist falsch.' }, 400)
    }
  }

  const hash = await hashPassword(body.password as string)
  await sql`
    update members set password_hash = ${hash}, failed_logins = 0, login_locked_until = null
    where email = ${email}`
  await endOtherSessions(c, email)
  return c.json({ ok: true })
})

/** Passwort entfernen – danach nur noch Anmeldung per Code */
auth.delete('/password', requireAuth, async (c) => {
  const email = c.get('member').email
  await sql`
    update members set password_hash = null, failed_logins = 0, login_locked_until = null
    where email = ${email}`
  await endOtherSessions(c, email)
  return c.json({ ok: true })
})

auth.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) await sql`delete from sessions where token_hash = ${sha256(token)}`
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return c.json({ ok: true })
})

auth.get('/me', requireAuth, (c) => c.json(c.get('member')))
