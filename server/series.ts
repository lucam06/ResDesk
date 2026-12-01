// Regelmäßige Platzbuchungen (Serien): anlegen, bearbeiten, komplett stornieren
import { Hono } from 'hono'
import type { ISql } from 'postgres'
import { requireAuth, type AuthEnv, type Member } from './auth.ts'
import { addDaysISO, formatDay, isISODate, isoWeekday, todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { publish } from './events.ts'
import { holidayOn } from './holidays.ts'
import { readJson } from './http.ts'
import { getRules, lastBookableDay, type Rules } from './rules.ts'
import { notifyFreed } from './watches.ts'
import { buildIcs, deskEvent } from './ics.ts'
import { renderMail } from './mail-layout.ts'
import { sendBookingMail } from './mail.ts'

export const series = new Hono<AuthEnv>()

/** Wie weit eine Serie höchstens in die Zukunft reicht */
const MAX_DAYS = 120

interface SeriesInput {
  deskId: string
  weekdays: number[] // 1 = Mo … 5 = Fr
  until: string // letzter Tag (einschließlich)
}

function parseInput(body: Record<string, unknown>): SeriesInput | string {
  const { deskId, weekdays, until } = body
  if (typeof deskId !== 'string') return 'Bitte einen Platz wählen.'
  if (
    !Array.isArray(weekdays) ||
    !weekdays.length ||
    !weekdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 5)
  ) {
    return 'Bitte mindestens einen Wochentag (Mo–Fr) wählen.'
  }
  const today = todayBerlin()
  if (!isISODate(until) || until < today) return 'Das Enddatum muss heute oder später sein.'
  if (until > addDaysISO(today, MAX_DAYS)) return `Eine Serie darf höchstens ${MAX_DAYS} Tage umfassen.`
  return { deskId, weekdays: [...new Set(weekdays as number[])].sort(), until }
}

/** Alle Tage von heute bis `until` an den gewählten Wochentagen */
function seriesDays({ weekdays, until }: SeriesInput): string[] {
  const days: string[] = []
  for (let d = todayBerlin(); d <= until; d = addDaysISO(d, 1)) {
    if (weekdays.includes(isoWeekday(d))) days.push(d)
  }
  return days
}

/**
 * Bucht die Tage; Feiertage, belegte und schon anders gebuchte Tage werden übersprungen
 * (und als „skipped“ gemeldet).
 */
async function bookDays(db: ISql, seriesId: number, input: SeriesInput, email: string, rules: Rules) {
  const days = seriesDays(input)
  const bookable = days.filter((d) => !holidayOn(d, rules.holidayState))
  const inserted = await db`
    insert into desk_bookings (desk_id, day, member_email, series_id, checked_in_at)
    select ${input.deskId}, d::date, ${email}, ${seriesId},
           case when d::date = ${todayBerlin()}::date then now() end -- heute gebucht = anwesend
    from unnest(${bookable}::text[]) as d
    on conflict do nothing
    returning id, to_char(day, 'YYYY-MM-DD') as day`
  const booked = inserted.map((r) => r.day as string).sort()
  return { inserted, booked, skipped: days.filter((d) => !booked.includes(d)) }
}

async function confirm(member: Member, subject: string, deskName: string, rows: { id: number; day: string }[]) {
  if (!member.email_confirmations || !rows.length) return
  void sendBookingMail(
    member.email,
    subject,
    renderMail({
      title: rows.length === 1 ? 'Platz gebucht' : 'Plätze gebucht',
      greeting: `Hallo ${member.display_name},`,
      paragraphs: [`${deskName} ist für ${rows.length === 1 ? 'diesen Tag' : 'diese Tage'} gebucht:`],
      items: rows.map((r) => formatDay(r.day)),
      button: 'Zu ResDesk',
      note: 'Die Kalenderdatei im Anhang trägt die Buchungen in deinen Kalender ein. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
    }),
    buildIcs(rows.map((r) => deskEvent({ ...r, desk_name: deskName }))),
  )
}

/** Regeln laden und prüfen, ob die Serie in den erlaubten Vorlauf passt */
async function rulesFor(input: SeriesInput): Promise<Rules | string> {
  const rules = await getRules()
  const last = lastBookableDay(rules)
  if (last && input.until > last) {
    return `Buchungen sind höchstens ${rules.maxDaysAhead} Tage im Voraus möglich (bis ${formatDay(last)}).`
  }
  return rules
}

const deskName = async (id: string) =>
  ((await sql`select name from desks where id = ${id}`)[0]?.name as string | undefined) ?? null

/** Eigene Serien mit Anzahl kommender Termine */
series.get('/desk-series', requireAuth, async (c) => {
  const rows = await sql`
    select s.id, s.desk_id, d.name as desk_name, s.weekdays,
           to_char(s.until, 'YYYY-MM-DD') as until,
           count(b.id) filter (where b.day >= ${todayBerlin()})::int as upcoming
    from desk_series s
    join desks d on d.id = s.desk_id
    left join desk_bookings b on b.series_id = s.id
    where s.member_email = ${c.get('member').email} and s.until >= ${todayBerlin()}
    group by s.id, d.name
    order by s.created_at`
  return c.json(rows)
})

/** Serie anlegen */
series.post('/desk-series', requireAuth, async (c) => {
  const input = parseInput(await readJson(c.req))
  if (typeof input === 'string') return c.json({ error: input }, 400)
  const rules = await rulesFor(input)
  if (typeof rules === 'string') return c.json({ error: rules }, 400)
  const name = await deskName(input.deskId)
  if (!name) return c.json({ error: 'Platz existiert nicht.' }, 400)
  const member = c.get('member')

  const result = await sql.begin(async (tx) => {
    const [row] = await tx`
      insert into desk_series (member_email, desk_id, weekdays, until)
      values (${member.email}, ${input.deskId}, ${input.weekdays}, ${input.until})
      returning id`
    return { id: row.id as number, ...(await bookDays(tx, row.id, input, member.email, rules)) }
  })
  await confirm(member, `Gebucht: ${name} an ${result.booked.length} Tagen`, name, result.inserted as never)
  publish({ kind: 'desks', days: result.booked })
  return c.json({ id: result.id, booked: result.booked, skipped: result.skipped }, 201)
})

/** Serie ändern: kommende Termine werden durch die neuen ersetzt. */
series.put('/desk-series/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  const input = parseInput(await readJson(c.req))
  if (typeof input === 'string') return c.json({ error: input }, 400)
  const rules = await rulesFor(input)
  if (typeof rules === 'string') return c.json({ error: rules }, 400)
  const name = await deskName(input.deskId)
  if (!name) return c.json({ error: 'Platz existiert nicht.' }, 400)
  const member = c.get('member')

  const result = await sql.begin(async (tx) => {
    const updated = await tx`
      update desk_series set desk_id = ${input.deskId}, weekdays = ${input.weekdays}, until = ${input.until}
      where id = ${id} and member_email = ${member.email}
      returning id`
    if (!updated.length) return null
    const removed = await tx`
      delete from desk_bookings where series_id = ${id} and day >= ${todayBerlin()}
      returning desk_id, to_char(day, 'YYYY-MM-DD') as day`
    return { removed, ...(await bookDays(tx, id, input, member.email, rules)) }
  })
  if (!result) return c.json({ error: 'Serie nicht gefunden.' }, 404)
  await confirm(member, `Serie geändert: ${name} an ${result.booked.length} Tagen`, name, result.inserted as never)
  publish({ kind: 'desks', days: [...new Set([...result.removed.map((r) => r.day as string), ...result.booked])] })
  // Freigewordene Plätze: alles Entfernte, das nicht gleich wieder (gleicher Platz, gleicher Tag) gebucht wurde
  void notifyFreed(
    result.removed
      .map((r) => ({ desk_id: r.desk_id as string, day: r.day as string }))
      .filter((r) => !(r.desk_id === input.deskId && result.booked.includes(r.day))),
    member.email,
  )
  return c.json({ id, booked: result.booked, skipped: result.skipped })
})

/** Serie beenden: alle kommenden Termine stornieren. Vergangene bleiben erhalten. */
series.delete('/desk-series/:id', requireAuth, async (c) => {
  const id = Number(c.req.param('id'))
  const member = c.get('member')
  const result = await sql.begin(async (tx) => {
    const [s] = await tx`
      select s.id, d.name as desk_name from desk_series s join desks d on d.id = s.desk_id
      where s.id = ${id} and s.member_email = ${member.email}`
    if (!s) return null
    const cancelled = await tx`
      delete from desk_bookings where series_id = ${id} and day >= ${todayBerlin()}
      returning id, desk_id, to_char(day, 'YYYY-MM-DD') as day`
    await tx`delete from desk_series where id = ${id}`
    return { deskName: s.desk_name as string, cancelled }
  })
  if (!result) return c.json({ error: 'Serie nicht gefunden.' }, 404)

  if (member.email_confirmations && result.cancelled.length) {
    void sendBookingMail(
      member.email,
      `Storniert: ${result.deskName} an ${result.cancelled.length} Tagen`,
      renderMail({
        title: 'Regelmäßige Buchung beendet',
        greeting: `Hallo ${member.display_name},`,
        paragraphs: [`deine regelmäßige Buchung von ${result.deskName} ist beendet. Diese Tage wurden storniert:`],
        items: result.cancelled.map((r) => formatDay(r.day)),
        note: 'Die Kalenderdatei im Anhang entfernt die Termine aus deinem Kalender. Diese Bestätigungen kannst du unter Einstellungen ausschalten.',
      }),
      buildIcs(
        result.cancelled.map((r) => ({ ...deskEvent({ ...r, desk_name: result.deskName }), cancelled: true })),
        'CANCEL',
      ),
    )
  }
  publish({ kind: 'desks', days: result.cancelled.map((r) => r.day as string) })
  void notifyFreed(
    result.cancelled.map((r) => ({ desk_id: r.desk_id as string, day: r.day as string })),
    member.email,
  )
  return c.json({ cancelled: result.cancelled.length })
})
