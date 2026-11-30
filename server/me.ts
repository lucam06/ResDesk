// Eigenes Profil, eigene Buchungen und Kalenderexport
import { randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { MEMBER_COLUMNS, requireAuth, type AuthEnv } from './auth.ts'
import { todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { readJson } from './http.ts'
import { buildIcs, deskEvent, roomEvent } from './ics.ts'

export const me = new Hono<AuthEnv>()

/** Einstellungen ändern: Name, Lieblingsplatz, Mail-Bestätigungen */
me.patch('/me', requireAuth, async (c) => {
  const body = await readJson(c.req)
  const email = c.get('member').email

  if ('displayName' in body) {
    const name = typeof body.displayName === 'string' ? body.displayName.trim() : ''
    if (!name || name.length > 80) return c.json({ error: 'Bitte einen Namen angeben.' }, 400)
    await sql`update members set display_name = ${name} where email = ${email}`
  }
  if ('favoriteDesk' in body) {
    const desk = body.favoriteDesk
    if (desk !== null && typeof desk !== 'string') return c.json({ error: 'Ungültiger Platz.' }, 400)
    await sql`update members set favorite_desk = ${desk} where email = ${email}`
  }
  if ('emailConfirmations' in body) {
    if (typeof body.emailConfirmations !== 'boolean') return c.json({ error: 'Ungültiger Wert.' }, 400)
    await sql`update members set email_confirmations = ${body.emailConfirmations} where email = ${email}`
  }

  const [member] = await sql`select ${MEMBER_COLUMNS} from members m where m.email = ${email}`
  return c.json(member)
})

async function upcoming(email: string) {
  const [desks, rooms] = await Promise.all([
    sql`
      select b.id, b.desk_id, d.name as desk_name, to_char(b.day, 'YYYY-MM-DD') as day, b.series_id
      from desk_bookings b join desks d on d.id = b.desk_id
      where b.member_email = ${email} and b.day >= ${todayBerlin()}
      order by b.day`,
    sql`
      select b.id, b.room_id, r.name as room_name, b.starts_at, b.ends_at
      from room_bookings b join rooms r on r.id = b.room_id
      where b.member_email = ${email} and b.ends_at > now()
      order by b.starts_at`,
  ])
  return { desks, rooms }
}

/** Alle kommenden eigenen Buchungen */
me.get('/my-bookings', requireAuth, async (c) => c.json(await upcoming(c.get('member').email)))

function icsResponse(body: string, filename: string) {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
    },
  })
}

/** Alle kommenden eigenen Buchungen als Kalenderdatei */
me.get('/my-bookings.ics', requireAuth, async (c) => {
  const { desks, rooms } = await upcoming(c.get('member').email)
  return icsResponse(buildIcs([...desks.map(deskEvent), ...rooms.map(roomEvent)]), 'resdesk.ics')
})

me.get('/desk-bookings/:id/ics', requireAuth, async (c) => {
  const [b] = await sql`
    select b.id, d.name as desk_name, to_char(b.day, 'YYYY-MM-DD') as day
    from desk_bookings b join desks d on d.id = b.desk_id
    where b.id = ${Number(c.req.param('id')) || 0} and b.member_email = ${c.get('member').email}`
  if (!b) return c.json({ error: 'Buchung nicht gefunden.' }, 404)
  return icsResponse(buildIcs([deskEvent(b)]), `resdesk-${b.day}.ics`)
})

me.get('/room-bookings/:id/ics', requireAuth, async (c) => {
  const [b] = await sql`
    select b.id, r.name as room_name, b.starts_at, b.ends_at
    from room_bookings b join rooms r on r.id = b.room_id
    where b.id = ${Number(c.req.param('id')) || 0} and b.member_email = ${c.get('member').email}`
  if (!b) return c.json({ error: 'Buchung nicht gefunden.' }, 404)
  return icsResponse(buildIcs([roomEvent(b)]), 'resdesk-raum.ics')
})

// ---- Kalender-Abo ----

/** Aktuellen Abo-Schlüssel abfragen (null = kein Abo) */
me.get('/calendar-feed', requireAuth, async (c) => {
  const [row] = await sql`select calendar_token from members where email = ${c.get('member').email}`
  return c.json({ token: row?.calendar_token ?? null })
})

/** Abo-Schlüssel erzeugen bzw. neu erzeugen (die alte Adresse wird ungültig) */
me.post('/calendar-feed', requireAuth, async (c) => {
  const token = randomBytes(24).toString('base64url')
  await sql`update members set calendar_token = ${token} where email = ${c.get('member').email}`
  return c.json({ token }, 201)
})

/** Abo beenden */
me.delete('/calendar-feed', requireAuth, async (c) => {
  await sql`update members set calendar_token = null where email = ${c.get('member').email}`
  return c.json({ ok: true })
})

/**
 * Die Abo-Adresse selbst – ohne Anmeldung, der Schlüssel in der Adresse genügt (Kalender-Apps
 * können sich nicht anmelden). Enthält die Buchungen der letzten 30 Tage und alle kommenden.
 */
me.get('/calendar/:file', async (c) => {
  const token = c.req.param('file').replace(/\.ics$/, '')
  if (token.length < 20) return c.json({ error: 'Nicht gefunden.' }, 404)
  const [member] = await sql`select email from members where calendar_token = ${token}`
  if (!member) return c.json({ error: 'Nicht gefunden.' }, 404)

  const [desks, rooms] = await Promise.all([
    sql`
      select b.id, d.name as desk_name, to_char(b.day, 'YYYY-MM-DD') as day
      from desk_bookings b join desks d on d.id = b.desk_id
      where b.member_email = ${member.email} and b.day >= current_date - 30`,
    sql`
      select b.id, r.name as room_name, b.starts_at, b.ends_at
      from room_bookings b join rooms r on r.id = b.room_id
      where b.member_email = ${member.email} and b.ends_at > now() - interval '30 days'`,
  ])
  const body = buildIcs([...desks.map(deskEvent), ...rooms.map(roomEvent)], 'PUBLISH', {
    name: 'ResDesk',
    refreshMinutes: 60,
  })
  return new Response(body, {
    headers: {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="resdesk.ics"',
      'Cache-Control': 'no-store',
      // Die Adresse ist geheim: nicht an Dritte weitergeben (Referrer) und nicht indexieren
      'X-Robots-Tag': 'noindex',
    },
  })
})
