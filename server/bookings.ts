import { Hono } from 'hono'
import { requireAuth, type AuthEnv } from './auth.ts'
import { berlinDate, formatDay, formatTime, isISODate, parseTimestamp, TIME_ZONE, todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { publish } from './events.ts'
import { holidayOn, holidaysBetween } from './holidays.ts'
import { readJson } from './http.ts'
import { dayProblem, getRules, lastBookableDay } from './rules.ts'
import { notifyFreed } from './watches.ts'
import { buildIcs, deskEvent, roomEvent } from './ics.ts'
import { renderMail } from './mail-layout.ts'
import { sendBookingMail } from './mail.ts'

export const bookings = new Hono<AuthEnv>()

function parseId(value: string): number | null {
  const id = Number(value)
  return Number.isInteger(id) && id > 0 ? id : null
}

bookings.get('/resources', requireAuth, async (c) => {
  const [desks, rooms, [layout], rules] = await Promise.all([
    sql`select id, name, plan_col, plan_row, chair, equipment from desks order by sort_order, id`,
    sql`select id, name, plan_col, plan_row, plan_span from rooms order by name`,
    sql`select value from settings where key = 'floor_plan'`,
    getRules(),
  ])
  return c.json({
    desks,
    rooms,
    layout: layout?.value ?? { cols: 3, rows: 5 },
    rules: { ...rules, lastBookableDay: lastBookableDay(rules) },
  })
})

bookings.get('/bookings', requireAuth, async (c) => {
  const day = c.req.query('day')
  if (!isISODate(day)) return c.json({ error: 'Ungültiges Datum.' }, 400)
  const me = c.get('member').email

  const [desks, rooms] = await Promise.all([
    sql`
      select b.id, b.desk_id, to_char(b.day, 'YYYY-MM-DD') as day,
             m.display_name as user_name, b.member_email = ${me} as mine,
             b.checked_in_at is not null as checked_in
      from desk_bookings b
      join members m on m.email = b.member_email
      where b.day = ${day}`,
    sql`
      select b.id, b.room_id, b.starts_at, b.ends_at,
             m.display_name as user_name, b.member_email = ${me} as mine
      from room_bookings b
      join members m on m.email = b.member_email
      where b.starts_at < ((${day}::date + 1)::timestamp at time zone ${TIME_ZONE})
        and b.ends_at   > (${day}::date::timestamp       at time zone ${TIME_ZONE})
      order by b.starts_at`,
  ])
  const [rules, watches] = await Promise.all([
    getRules(),
    sql`select id, desk_id from desk_watches where member_email = ${me} and day = ${day}`,
  ])
  return c.json({ desks, rooms, holiday: holidayOn(day, rules.holidayState), watches })
})

/** Kurzübersicht für einen Zeitraum (z. B. eine Woche): Belegung und eigene Buchungen je Tag. */
bookings.get('/overview', requireAuth, async (c) => {
  const from = c.req.query('from')
  const to = c.req.query('to')
  if (!isISODate(from) || !isISODate(to) || to < from) {
    return c.json({ error: 'Ungültiger Zeitraum.' }, 400)
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000
  if (days > 31) return c.json({ error: 'Zeitraum zu lang.' }, 400)
  const me = c.get('member').email

  const [desks, rooms] = await Promise.all([
    sql`
      select to_char(b.day, 'YYYY-MM-DD') as day,
             count(*)::int as booked,
             max(d.name) filter (where b.member_email = ${me}) as my_desk
      from desk_bookings b
      join desks d on d.id = b.desk_id
      where b.day between ${from} and ${to}
      group by b.day`,
    sql`
      select to_char((b.starts_at at time zone ${TIME_ZONE})::date, 'YYYY-MM-DD') as day,
             count(*)::int as mine
      from room_bookings b
      where b.member_email = ${me}
        and b.starts_at >= (${from}::date::timestamp       at time zone ${TIME_ZONE})
        and b.starts_at <  ((${to}::date + 1)::timestamp at time zone ${TIME_ZONE})
      group by 1`,
  ])
  const rules = await getRules()
  return c.json({ desks, rooms, holidays: holidaysBetween(from, to, rules.holidayState) })
})

/** Wer sitzt wann wo? (für die Wochenübersicht) */
bookings.get('/presence', requireAuth, async (c) => {
  const from = c.req.query('from')
  const to = c.req.query('to')
  if (!isISODate(from) || !isISODate(to) || to < from) {
    return c.json({ error: 'Ungültiger Zeitraum.' }, 400)
  }
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 31) {
    return c.json({ error: 'Zeitraum zu lang.' }, 400)
  }
  const me = c.get('member').email
  const rows = await sql`
    select to_char(b.day, 'YYYY-MM-DD') as day, b.desk_id, d.name as desk_name,
           m.display_name as user_name, b.member_email = ${me} as mine
    from desk_bookings b
    join desks d on d.id = b.desk_id
    join members m on m.email = b.member_email
    where b.day between ${from} and ${to}
    order by m.display_name, b.day`
  return c.json(rows)
})

bookings.post('/desk-bookings', requireAuth, async (c) => {
  const { deskId, day } = await readJson(c.req)
  if (typeof deskId !== 'string' || !isISODate(day)) {
    return c.json({ error: 'Ungültige Anfrage.' }, 400)
  }
  const problem = dayProblem(day, await getRules())
  if (problem) return c.json({ error: problem }, 400)
  const member = c.get('member')
  const [booking] = await sql`
    with b as (
      insert into desk_bookings (desk_id, day, member_email, checked_in_at)
      values (${deskId}, ${day}, ${member.email}, case when ${day}::date = ${todayBerlin()}::date then now() end)
      returning id, desk_id, day
    )
    select b.id, d.name as desk_name, to_char(b.day, 'YYYY-MM-DD') as day
    from b join desks d on d.id = b.desk_id`
  if (member.email_confirmations) {
    void sendBookingMail(
      member.email,
      `Gebucht: ${booking.desk_name} am ${formatDay(booking.day)}`,
      renderMail({
        title: 'Platz gebucht',
        greeting: `Hallo ${member.display_name},`,
        paragraphs: ['deine Buchung ist bestätigt.'],
        facts: [
          ['Platz', booking.desk_name],
          ['Tag', formatDay(booking.day)],
        ],
        button: 'Zu ResDesk',
        note: 'Die Kalenderdatei im Anhang trägt die Buchung in deinen Kalender ein. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
      }),
      buildIcs([deskEvent(booking)]),
    )
  }
  publish({ kind: 'desks', days: [booking.day] })
  return c.json({ ok: true, id: booking.id }, 201)
})

bookings.delete('/desk-bookings/:id', requireAuth, async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'Ungültige ID.' }, 400)
  const member = c.get('member')
  const [deleted] = await sql`
    with b as (
      delete from desk_bookings
      where id = ${id} and member_email = ${member.email} and day >= ${todayBerlin()}
      returning id, desk_id, day
    )
    select b.id, b.desk_id, d.name as desk_name, to_char(b.day, 'YYYY-MM-DD') as day
    from b join desks d on d.id = b.desk_id`
  if (!deleted) return c.json({ error: 'Buchung nicht gefunden.' }, 404)
  void notifyFreed([{ desk_id: deleted.desk_id, day: deleted.day }], member.email)
  if (member.email_confirmations) {
    void sendBookingMail(
      member.email,
      `Storniert: ${deleted.desk_name} am ${formatDay(deleted.day)}`,
      renderMail({
        title: 'Buchung storniert',
        greeting: `Hallo ${member.display_name},`,
        paragraphs: ['deine Buchung wurde storniert.'],
        facts: [
          ['Platz', deleted.desk_name],
          ['Tag', formatDay(deleted.day)],
        ],
        note: 'Die Kalenderdatei im Anhang entfernt den Termin aus deinem Kalender. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
      }),
      buildIcs([{ ...deskEvent(deleted), cancelled: true }], 'CANCEL'),
    )
  }
  publish({ kind: 'desks', days: [deleted.day] })
  return c.json({ ok: true })
})

bookings.post('/room-bookings', requireAuth, async (c) => {
  const body = await readJson(c.req)
  const start = parseTimestamp(body.startsAt)
  const end = parseTimestamp(body.endsAt)
  if (typeof body.roomId !== 'string' || !start || !end) {
    return c.json({ error: 'Ungültige Anfrage.' }, 400)
  }
  if (end.getTime() <= Date.now()) {
    return c.json({ error: 'Vergangene Zeiträume können nicht gebucht werden.' }, 400)
  }
  const rules = await getRules()
  const problem = dayProblem(berlinDate(start), rules)
  if (problem) return c.json({ error: problem }, 400)
  const minutes = (end.getTime() - start.getTime()) / 60_000
  if (rules.maxRoomMinutes !== null && minutes > rules.maxRoomMinutes) {
    return c.json({ error: `Räume können höchstens ${rules.maxRoomMinutes} Minuten am Stück gebucht werden.` }, 400)
  }
  const member = c.get('member')
  const [booking] = await sql`
    with b as (
      insert into room_bookings (room_id, starts_at, ends_at, member_email)
      values (${body.roomId}, ${start}, ${end}, ${member.email})
      returning id, room_id, starts_at, ends_at
    )
    select b.id, r.name as room_name, b.starts_at, b.ends_at
    from b join rooms r on r.id = b.room_id`
  if (member.email_confirmations) {
    const when = `${formatDay(berlinDate(start))}, ${formatTime(start)}–${formatTime(end)}`
    void sendBookingMail(
      member.email,
      `Gebucht: ${booking.room_name} ${when}`,
      renderMail({
        title: 'Raum gebucht',
        greeting: `Hallo ${member.display_name},`,
        paragraphs: ['deine Buchung ist bestätigt.'],
        facts: [
          ['Raum', booking.room_name],
          ['Tag', formatDay(berlinDate(start))],
          ['Zeit', `${formatTime(start)}–${formatTime(end)} Uhr`],
        ],
        button: 'Zu ResDesk',
        note: 'Die Kalenderdatei im Anhang trägt die Buchung in deinen Kalender ein. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
      }),
      buildIcs([roomEvent(booking)]),
    )
  }
  publish({ kind: 'rooms', days: [berlinDate(start)] })
  return c.json({ ok: true, id: booking.id }, 201)
})

bookings.delete('/room-bookings/:id', requireAuth, async (c) => {
  const id = parseId(c.req.param('id'))
  if (!id) return c.json({ error: 'Ungültige ID.' }, 400)
  const member = c.get('member')
  const [deleted] = await sql`
    with b as (
      delete from room_bookings
      where id = ${id} and member_email = ${member.email} and ends_at > now()
      returning id, room_id, starts_at, ends_at
    )
    select b.id, r.name as room_name, b.starts_at, b.ends_at
    from b join rooms r on r.id = b.room_id`
  if (!deleted) return c.json({ error: 'Buchung nicht gefunden.' }, 404)
  if (member.email_confirmations) {
    const start = new Date(deleted.starts_at)
    const when = `${formatDay(berlinDate(start))}, ${formatTime(start)}–${formatTime(new Date(deleted.ends_at))}`
    void sendBookingMail(
      member.email,
      `Storniert: ${deleted.room_name} ${when}`,
      renderMail({
        title: 'Buchung storniert',
        greeting: `Hallo ${member.display_name},`,
        paragraphs: ['deine Buchung wurde storniert.'],
        facts: [
          ['Raum', deleted.room_name],
          ['Tag', formatDay(berlinDate(start))],
          ['Zeit', `${formatTime(start)}–${formatTime(new Date(deleted.ends_at))} Uhr`],
        ],
        note: 'Die Kalenderdatei im Anhang entfernt den Termin aus deinem Kalender. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
      }),
      buildIcs([{ ...roomEvent(deleted), cancelled: true }], 'CANCEL'),
    )
  }
  publish({ kind: 'rooms', days: [berlinDate(new Date(deleted.starts_at))] })
  return c.json({ ok: true })
})
