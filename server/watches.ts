// „Benachrichtigen, wenn frei“: Wartelisten für Plätze und die Mail, wenn einer frei wird
import { Hono } from 'hono'
import { requireAuth, type AuthEnv } from './auth.ts'
import { formatDay, isISODate } from './dates.ts'
import { sql } from './db.ts'
import { readJson } from './http.ts'
import { renderMail } from './mail-layout.ts'
import { sendMail } from './mail.ts'
import { dayProblem, getRules } from './rules.ts'

export const watches = new Hono<AuthEnv>()

const MAX_WATCHES = 20 // pro Person, gegen Missbrauch

/** Eigene kommende Benachrichtigungen */
watches.get('/desk-watches', requireAuth, async (c) => {
  const rows = await sql`
    select w.id, to_char(w.day, 'YYYY-MM-DD') as day, w.desk_id, d.name as desk_name
    from desk_watches w left join desks d on d.id = w.desk_id
    where w.member_email = ${c.get('member').email} and w.day >= current_date
    order by w.day, d.sort_order nulls first`
  return c.json(rows)
})

/** Benachrichtigung anlegen: für einen Platz oder (deskId null) für irgendeinen */
watches.post('/desk-watches', requireAuth, async (c) => {
  const { day, deskId } = await readJson(c.req)
  if (!isISODate(day) || (deskId !== null && typeof deskId !== 'string')) {
    return c.json({ error: 'Ungültige Anfrage.' }, 400)
  }
  const problem = dayProblem(day, await getRules())
  if (problem) return c.json({ error: problem }, 400)
  const email = c.get('member').email

  const [{ count }] = await sql`
    select count(*)::int as count from desk_watches where member_email = ${email} and day >= current_date`
  if (count >= MAX_WATCHES) {
    return c.json({ error: `Höchstens ${MAX_WATCHES} Benachrichtigungen gleichzeitig.` }, 400)
  }
  const [mine] = await sql`select 1 from desk_bookings where member_email = ${email} and day = ${day}`
  if (mine) return c.json({ error: 'Du hast an diesem Tag schon einen Platz.' }, 400)

  const [row] = await sql`
    insert into desk_watches (member_email, day, desk_id) values (${email}, ${day}, ${deskId})
    on conflict on constraint one_watch_per_desk_and_day do update set created_at = desk_watches.created_at
    returning id`
  return c.json({ id: row.id }, 201)
})

watches.delete('/desk-watches/:id', requireAuth, async (c) => {
  const deleted = await sql`
    delete from desk_watches
    where id = ${Number(c.req.param('id')) || 0} and member_email = ${c.get('member').email}
    returning id`
  if (!deleted.length) return c.json({ error: 'Nicht gefunden.' }, 404)
  return c.json({ ok: true })
})

/**
 * Plätze sind frei geworden: Wartende benachrichtigen (einmalig) – aber nur, wenn der Platz
 * jetzt wirklich noch frei ist und die Person an dem Tag noch keinen Platz hat.
 */
export async function notifyFreed(freed: { desk_id: string; day: string }[], freedBy?: string) {
  for (const { desk_id, day } of freed) {
    const [stillFree] = await sql`
      select d.name from desks d
      where d.id = ${desk_id}
        and not exists (select 1 from desk_bookings b where b.desk_id = d.id and b.day = ${day})`
    if (!stillFree) continue

    // Benachrichtigungen „verbrauchen“: löschen und zurückgeben, wer informiert wird
    const notified = await sql`
      delete from desk_watches w
      using members m
      where m.email = w.member_email
        and w.day = ${day}
        and (w.desk_id = ${desk_id} or w.desk_id is null)
        and w.member_email is distinct from ${freedBy ?? null}
        and not exists (select 1 from desk_bookings b where b.member_email = w.member_email and b.day = ${day})
      returning w.member_email, m.display_name`

    for (const person of notified) {
      void sendMail({
        to: person.member_email,
        subject: `Frei: ${stillFree.name} am ${formatDay(day)}`,
        ...renderMail({
          title: 'Ein Platz ist frei geworden',
          greeting: `Hallo ${person.display_name},`,
          paragraphs: ['ein Platz, auf den du gewartet hast, ist jetzt frei. Wer zuerst bucht, bekommt ihn.'],
          facts: [
            ['Platz', stillFree.name],
            ['Tag', formatDay(day)],
          ],
          button: 'Jetzt buchen',
          note: 'Diese Benachrichtigung war einmalig.',
        }),
      })
    }
  }
}
