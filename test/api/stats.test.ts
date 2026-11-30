import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { addDays, call, clearBookings, isWeekend, member, sql, todayBerlin } from './helpers.ts'

// Server-Module erst nach dem Helfer laden (sonst falsche Datenbank)
const { cleanup } = await import('../../server/cleanup.ts')

let admin: string
let user: string

before(async () => {
  admin = await member('chef@example.com', 'Chefin', { admin: true })
  user = await member('anna@example.com', 'Anna Beispiel')
})
beforeEach(async () => {
  await clearBookings()
  await sql`truncate usage_desk, usage_room, desk_releases`
  await sql`delete from settings where key = 'rules'`
})
after(() => sql.end())

/** Die letzten n Werktage vor heute (ohne heute), neueste zuerst */
function pastWorkdays(n: number) {
  const days: string[] = []
  for (let d = addDays(todayBerlin(), -1); days.length < n; d = addDays(d, -1)) if (!isWeekend(d)) days.push(d)
  return days
}

describe('Auslastung', () => {
  it('ist nur für Admins und prüft den Zeitraum', async () => {
    assert.equal((await call(user, 'GET', '/admin/stats?weeks=4')).status, 403)
    assert.equal((await call(admin, 'GET', '/admin/stats?weeks=5')).status, 400)
    assert.equal((await call(admin, 'GET', '/admin/stats?weeks=4')).status, 200)
  })

  it('berechnet Belegung gesamt, pro Platz und Wochentag – aus Buchungen und Archiv', async () => {
    const [d1, d2] = pastWorkdays(2)
    // d1: 2 Plätze gebucht (live), d2: 1 Platz aus dem Archiv (anonym)
    await sql`insert into desk_bookings (desk_id, day, member_email) values ('P1', ${d1}, 'anna@example.com'), ('P2', ${d1}, 'chef@example.com')`
    await sql`insert into usage_desk (day, desk_id) values (${d2}, 'P1')`
    await sql`insert into usage_room (day, room_id, minutes) values (${d2}, 'silent', 90)`
    await sql`insert into desk_releases (desk_id, day) values ('P3', ${d1})`

    const { data } = await call(admin, 'GET', '/admin/stats?weeks=4')
    assert.equal(data.deskCount, 8)
    const workdays = data.workdays as number
    assert.ok(workdays >= 19 && workdays <= 20, `Werktage in 4 Wochen: ${workdays}`)
    assert.equal(data.occupancy, 3 / (workdays * 8))

    const p1 = data.byDesk.find((d: any) => d.id === 'P1')
    assert.equal(p1.booked, 2)
    assert.equal(p1.occupancy, 2 / workdays)

    const weekday = new Date(`${d1}T12:00:00Z`).getUTCDay()
    const wd = data.byWeekday.find((w: any) => w.weekday === weekday)
    assert.ok(wd.occupancy > 0)
    assert.equal(data.byWeekday.length, 5)
    assert.equal(data.roomHours, 1.5)
    assert.equal(data.releases, 1)
  })

  it('zählt Feiertage nicht als Arbeitstage', async () => {
    const without = (await call(admin, 'GET', '/admin/stats?weeks=52')).data.workdays
    await sql`insert into settings (key, value) values ('rules', ${sql.json({ holidayState: 'BY' })})`
    const withHolidays = (await call(admin, 'GET', '/admin/stats?weeks=52')).data.workdays
    assert.ok(withHolidays < without, `${withHolidays} < ${without}`)
  })
})

describe('Aufräumen', () => {
  it('übernimmt alte Buchungen anonym in die Statistik und löscht sie dann', async () => {
    const old = addDays(todayBerlin(), -40)
    await sql`insert into desk_bookings (desk_id, day, member_email) values ('P4', ${old}, 'anna@example.com')`
    await sql`insert into room_bookings (room_id, starts_at, ends_at, member_email)
              values ('silent', ${old}::date + time '09:00', ${old}::date + time '10:30', 'anna@example.com')`
    await cleanup()

    assert.equal((await sql`select * from desk_bookings`).length, 0)
    assert.equal((await sql`select * from room_bookings`).length, 0)
    const usage = await sql`select to_char(day, 'YYYY-MM-DD') as day, desk_id from usage_desk`
    assert.deepEqual([...usage], [{ day: old, desk_id: 'P4' }])
    const rooms = await sql`select minutes from usage_room`
    assert.equal(rooms[0].minutes, 90)
    const columns = await sql`select column_name from information_schema.columns where table_name in ('usage_desk', 'usage_room')`
    assert.ok(!columns.some((c) => /member|email/.test(c.column_name)), 'keine personenbezogenen Spalten')
  })
})
