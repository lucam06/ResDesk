import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { easterSunday, holidaysBetween, holidayOn } from '../../server/holidays.ts'
import { addDays, at, call, clearBookings, member, sql, todayBerlin, workday } from './helpers.ts'

let anna: string
let admin: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  admin = await member('chef@example.com', 'Chefin', { admin: true })
})
beforeEach(async () => {
  await clearBookings()
  await sql`delete from settings where key = 'rules'`
})
after(() => sql.end())

const setRules = (rules: object) =>
  call(admin, 'PUT', '/admin/rules', { maxDaysAhead: null, maxRoomMinutes: null, holidayState: null, ...rules })

describe('Feiertage', () => {
  it('berechnet Ostern und bewegliche Feiertage', () => {
    assert.equal(easterSunday(2026).toISOString().slice(0, 10), '2026-04-05')
    assert.equal(easterSunday(2027).toISOString().slice(0, 10), '2027-03-28')
    assert.equal(holidayOn('2026-04-03', 'NI'), 'Karfreitag')
    assert.equal(holidayOn('2026-05-14', 'HH'), 'Christi Himmelfahrt')
    assert.equal(holidayOn('2026-06-04', 'BY'), 'Fronleichnam')
    assert.equal(holidayOn('2026-06-04', 'NI'), null, 'Fronleichnam nicht in Niedersachsen')
    assert.equal(holidayOn('2026-11-18', 'SN'), 'Buß- und Bettag')
    assert.equal(holidayOn('2026-10-31', 'BY'), null)
    assert.equal(holidayOn('2026-10-31', 'SH'), 'Reformationstag')
  })

  it('listet Feiertage über den Jahreswechsel', () => {
    const list = holidaysBetween('2026-12-20', '2027-01-07', 'BW')
    assert.deepEqual(
      list.map((h) => h.name),
      ['1. Weihnachtstag', '2. Weihnachtstag', 'Neujahr', 'Heilige Drei Könige'],
    )
    assert.deepEqual(holidaysBetween('2026-12-20', '2027-01-07', null), [])
  })
})

describe('Buchungsregeln', () => {
  it('sind nur für Admins änderbar und werden geprüft', async () => {
    assert.equal((await call(anna, 'PUT', '/admin/rules', { maxDaysAhead: 5 })).status, 403)
    assert.equal((await setRules({ maxDaysAhead: 0 })).status, 400)
    assert.equal((await setRules({ maxRoomMinutes: 50 })).status, 400, 'nur Viertelstunden')
    assert.equal((await setRules({ holidayState: 'XX' })).status, 400)
    assert.equal((await setRules({ maxDaysAhead: 14, maxRoomMinutes: 120, holidayState: 'BY' })).status, 200)

    const res = await call(anna, 'GET', '/resources')
    assert.equal(res.data.rules.maxDaysAhead, 14)
    assert.equal(res.data.rules.lastBookableDay, addDays(todayBerlin(), 14))
  })

  it('begrenzt die Vorausbuchung für Plätze, Räume und Serien', async () => {
    await setRules({ maxDaysAhead: 7 })
    const far = workday(10)
    const desk = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: far })
    assert.equal(desk.status, 400)
    assert.match(desk.data.error, /7 Tage im Voraus/)

    const room = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(far, '09:00'),
      endsAt: at(far, '10:00'),
    })
    assert.equal(room.status, 400)

    const series = await call(anna, 'POST', '/desk-series', { deskId: 'P1', weekdays: [1, 2, 3, 4, 5], until: far })
    assert.equal(series.status, 400)

    assert.equal((await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: workday(1) })).status, 201)
  })

  it('begrenzt die Raumdauer', async () => {
    await setRules({ maxRoomMinutes: 60 })
    const day = workday(1)
    const long = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:00'),
      endsAt: at(day, '10:15'),
    })
    assert.equal(long.status, 400)
    assert.match(long.data.error, /60 Minuten/)
    const ok = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:00'),
      endsAt: at(day, '10:00'),
    })
    assert.equal(ok.status, 201)
  })

  it('sperrt Feiertage und meldet sie in den Übersichten', async () => {
    // Nächsten Werktag-Feiertag in Bayern innerhalb eines Jahres finden
    const holiday = holidaysBetween(todayBerlin(), addDays(todayBerlin(), 365), 'BY').find(
      (h) => h.day > todayBerlin() && ![0, 6].includes(new Date(`${h.day}T12:00:00Z`).getUTCDay()),
    )!
    await setRules({ holidayState: 'BY' })

    const res = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: holiday.day })
    assert.equal(res.status, 400)
    assert.match(res.data.error, new RegExp(holiday.name))

    const bookings = await call(anna, 'GET', `/bookings?day=${holiday.day}`)
    assert.equal(bookings.data.holiday, holiday.name)
    const overview = await call(anna, 'GET', `/overview?from=${holiday.day}&to=${holiday.day}`)
    assert.deepEqual(overview.data.holidays, [holiday])
  })

  it('überspringt Feiertage in Serien', async () => {
    const holiday = holidaysBetween(todayBerlin(), addDays(todayBerlin(), 110), 'BY').find(
      (h) => h.day > todayBerlin() && ![0, 6].includes(new Date(`${h.day}T12:00:00Z`).getUTCDay()),
    )
    if (!holiday) return // in den nächsten 110 Tagen kein Feiertag an einem Werktag
    await setRules({ holidayState: 'BY' })
    const res = await call(anna, 'POST', '/desk-series', {
      deskId: 'P2',
      weekdays: [1, 2, 3, 4, 5],
      until: holiday.day,
    })
    assert.equal(res.status, 201)
    assert.ok(res.data.skipped.includes(holiday.day))
    assert.ok(!res.data.booked.includes(holiday.day))
  })
})
