// Check-in: Wer einen Platz für heute hat, checkt bis zur eingestellten Uhrzeit ein –
// sonst wird der Platz freigegeben (wenn die Regel unter Verwaltung → Regeln aktiv ist).
import { Hono } from 'hono'
import { requireAuth, type AuthEnv } from './auth.ts'
import { formatDay, TIME_ZONE, todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { publish } from './events.ts'
import { renderMail } from './mail-layout.ts'
import { sendMail } from './mail.ts'
import { getRules } from './rules.ts'
import { notifyFreed } from './watches.ts'

export const checkin = new Hono<AuthEnv>()

/** Uhrzeit in Berlin als "HH:MM" */
const berlinTime = (d: Date) =>
  new Intl.DateTimeFormat('de-DE', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' }).format(d)

checkin.post('/desk-bookings/:id/check-in', requireAuth, async (c) => {
  const updated = await sql`
    update desk_bookings set checked_in_at = coalesce(checked_in_at, now())
    where id = ${Number(c.req.param('id')) || 0}
      and member_email = ${c.get('member').email}
      and day = ${todayBerlin()}
    returning id`
  if (!updated.length) return c.json({ error: 'Einchecken geht nur für deinen heutigen Platz.' }, 404)
  publish({ kind: 'desks', days: [todayBerlin()] })
  return c.json({ ok: true })
})

/**
 * Plätze ohne Check-in freigeben, sobald die Frist vorbei ist. Idempotent – läuft regelmäßig.
 * @returns Anzahl freigegebener Plätze
 */
export async function releaseNoShows(now = new Date()): Promise<number> {
  const rules = await getRules()
  if (!rules.checkInRequired || berlinTime(now) < rules.checkInUntil) return 0
  const today = todayBerlin()

  const released = await sql.begin(async (tx) => {
    const rows = await tx`
      delete from desk_bookings b
      using desks d, members m
      where d.id = b.desk_id and m.email = b.member_email
        and b.day = ${today} and b.checked_in_at is null
      returning b.desk_id, d.name as desk_name, b.member_email, m.display_name`
    for (const r of rows) {
      await tx`insert into desk_releases (desk_id, day) values (${r.desk_id}, ${today})`
    }
    return rows
  })
  if (!released.length) return 0

  console.log(`Check-in: ${released.length} Platz/Plätze ohne Check-in freigegeben`)
  publish({ kind: 'desks', days: [today] })
  for (const r of released) {
    void sendMail({
      to: r.member_email,
      subject: `Freigegeben: ${r.desk_name} am ${formatDay(today)}`,
      ...renderMail({
        title: 'Platz freigegeben',
        greeting: `Hallo ${r.display_name},`,
        paragraphs: [
          `du hast heute nicht bis ${rules.checkInUntil} Uhr eingecheckt. Deshalb wurde dein Platz für andere freigegeben.`,
        ],
        facts: [
          ['Platz', r.desk_name],
          ['Tag', formatDay(today)],
        ],
        button: 'Neu buchen',
        note: 'Ist noch ein Platz frei, kannst du ihn neu buchen.',
      }),
    })
  }
  await notifyFreed(released.map((r) => ({ desk_id: r.desk_id as string, day: today })))
  return released.length
}

export function startCheckInJob(): void {
  const run = () => releaseNoShows().catch((err) => console.error('Check-in-Freigabe fehlgeschlagen:', err))
  void run()
  setInterval(run, 60 * 1000).unref() // jede Minute prüfen
}
