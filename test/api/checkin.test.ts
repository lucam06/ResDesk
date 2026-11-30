import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { call, clearBookings, member, outbox, sql, todayBerlin, workday } from './helpers.ts'

// Server-Module erst nach dem Helfer laden – sonst nutzt die Verbindung die normale Datenbank
const { releaseNoShows } = await import('../../server/checkin.ts')

let anna: string
let ben: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  ben = await member('ben@example.com', 'Ben Muster')
})
beforeEach(async () => {
  await clearBookings()
  await sql`truncate desk_releases, desk_watches`
  await sql`delete from settings where key = 'rules'`
})
after(() => sql.end())

const requireCheckIn = (until = '10:00') =>
  sql`insert into settings (key, value) values ('rules', ${sql.json({ checkInRequired: true, checkInUntil: until })})
      on conflict (key) do update set value = excluded.value`

/** Zeitpunkt heute in Berlin (für den Job) */
const todayAt = (hhmm: string) => {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', timeZoneName: 'longOffset' })
    .formatToParts(new Date()).find((p) => p.type === 'timeZoneName')!.value.replace('GMT', '')
  return new Date(`${todayBerlin()}T${hhmm}:00${offset || '+00:00'}`)
}

/** Buchung für heute direkt anlegen (Wochenende/Uhrzeit spielen für den Job keine Rolle) */
const bookToday = (email: string, deskId: string, checkedIn = false) =>
  sql`insert into desk_bookings (desk_id, day, member_email, checked_in_at)
      values (${deskId}, ${todayBerlin()}, ${email}, ${checkedIn ? new Date() : null}) returning id`

describe('Check-in', () => {
  it('gibt Plätze ohne Check-in nach der Frist frei – nur wenn die Regel aktiv ist', async () => {
    await bookToday('anna@example.com', 'P1')
    assert.equal(await releaseNoShows(todayAt('11:00')), 0, 'Regel aus: nichts passiert')

    await requireCheckIn('10:00')
    assert.equal(await releaseNoShows(todayAt('09:59')), 0, 'vor der Frist')
    assert.equal(await releaseNoShows(todayAt('10:00')), 1)
    assert.equal((await sql`select * from desk_bookings`).length, 0)
    assert.equal((await sql`select * from desk_releases`).length, 1)
    assert.match(outbox.find((m) => m.to === 'anna@example.com')!.subject, /Freigegeben: Platz 1/)
  })

  it('lässt eingecheckte Plätze in Ruhe und benachrichtigt Wartende', async () => {
    await requireCheckIn('10:00')
    const [own] = await bookToday('anna@example.com', 'P1')
    await bookToday('ben@example.com', 'P2')
    await sql`insert into desk_watches (member_email, day, desk_id) values ('cleo@example.com', ${todayBerlin()}, 'P2')`
      .catch(async () => {
        await member('cleo@example.com', 'Cleo Test')
        await sql`insert into desk_watches (member_email, day, desk_id) values ('cleo@example.com', ${todayBerlin()}, 'P2')`
      })

    assert.equal((await call(anna, 'POST', `/desk-bookings/${own.id}/check-in`)).status, 200)
    assert.equal(await releaseNoShows(todayAt('10:30')), 1, 'nur Ben wird freigegeben')
    const left = await sql`select desk_id from desk_bookings`
    assert.deepEqual(left.map((r) => r.desk_id), ['P1'])
    assert.ok(outbox.some((m) => m.to === 'cleo@example.com' && /Frei: Platz 2/.test(m.subject)))
  })

  it('erlaubt Check-in nur für den eigenen heutigen Platz', async () => {
    const [own] = await bookToday('anna@example.com', 'P1')
    assert.equal((await call(ben, 'POST', `/desk-bookings/${own.id}/check-in`)).status, 404)
    const future = await call(anna, 'POST', '/desk-bookings', { deskId: 'P3', day: workday(1) })
    assert.equal((await call(anna, 'POST', `/desk-bookings/${future.data.id}/check-in`)).status, 404)
  })

  it('meldet den Check-in-Status in der Tagesansicht', async () => {
    const [own] = await bookToday('anna@example.com', 'P1')
    const before = await call(anna, 'GET', `/bookings?day=${todayBerlin()}`)
    assert.equal(before.data.desks[0].checked_in, false)
    await call(anna, 'POST', `/desk-bookings/${own.id}/check-in`)
    const after = await call(anna, 'GET', `/bookings?day=${todayBerlin()}`)
    assert.equal(after.data.desks[0].checked_in, true)
  })

  it('prüft die Frist in den Regeln', async () => {
    const admin = await member('chef@example.com', 'Chefin', { admin: true })
    const set = (body: object) => call(admin, 'PUT', '/admin/rules', body)
    assert.equal((await set({ checkInRequired: true, checkInUntil: '10:10' })).status, 400)
    assert.equal((await set({ checkInRequired: true, checkInUntil: '20:00' })).status, 400)
    const ok = await set({ checkInRequired: true, checkInUntil: '09:30' })
    assert.equal(ok.status, 200)
    assert.equal(ok.data.rules.checkInUntil, '09:30')
  })
})
