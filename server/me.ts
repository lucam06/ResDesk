// Eigenes Profil, eigene Buchungen und Kalenderexport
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
