import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { addDays, call, clearBookings, member, sql, todayBerlin, workday } from './helpers.ts'

let anna: string
let ben: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  ben = await member('ben@example.com', 'Ben Muster')
})
beforeEach(clearBookings)
after(() => sql.end())

const ALL_WEEKDAYS = [1, 2, 3, 4, 5]
const myDesks = async (cookie: string) => (await call(cookie, 'GET', '/my-bookings')).data.desks

describe('Serien', () => {
  it('bucht alle Werktage im Zeitraum und überspringt belegte Tage', async () => {
    const blocked = workday(2)
    await call(ben, 'POST', '/desk-bookings', { deskId: 'P3', day: blocked })

    const until = workday(5)
    const res = await call(anna, 'POST', '/desk-series', { deskId: 'P3', weekdays: ALL_WEEKDAYS, until })
    assert.equal(res.status, 201)
    assert.ok(res.data.skipped.includes(blocked))
    assert.ok(!res.data.booked.includes(blocked))
    assert.ok(res.data.booked.length >= 4)

    const list = await call(anna, 'GET', '/desk-series')
    assert.equal(list.data.length, 1)
    assert.equal(list.data[0].upcoming, res.data.booked.length)
    assert.ok((await myDesks(anna)).every((d: any) => d.series_id === res.data.id))
  })

  it('ersetzt beim Bearbeiten die kommenden Termine', async () => {
    const until = workday(10)
    const { data } = await call(anna, 'POST', '/desk-series', { deskId: 'P1', weekdays: ALL_WEEKDAYS, until })
    const edit = await call(anna, 'PUT', `/desk-series/${data.id}`, { deskId: 'P2', weekdays: [3], until })
    assert.equal(edit.status, 200)

    const desks = await myDesks(anna)
    assert.ok(desks.length >= 1)
    assert.ok(desks.every((d: any) => d.desk_id === 'P2'))
    assert.ok(desks.every((d: any) => new Date(`${d.day}T12:00:00Z`).getUTCDay() === 3), 'nur Mittwoche')
  })

  it('storniert beim Beenden alle kommenden Termine', async () => {
    const { data } = await call(anna, 'POST', '/desk-series', {
      deskId: 'P1',
      weekdays: ALL_WEEKDAYS,
      until: workday(4),
    })
    const del = await call(anna, 'DELETE', `/desk-series/${data.id}`)
    assert.equal(del.status, 200)
    assert.equal(del.data.cancelled, data.booked.length)
    assert.equal((await myDesks(anna)).length, 0)
    assert.equal((await call(anna, 'GET', '/desk-series')).data.length, 0)
  })

  it('lässt fremde Serien nicht ändern', async () => {
    const { data } = await call(anna, 'POST', '/desk-series', { deskId: 'P1', weekdays: [1], until: workday(10) })
    assert.equal((await call(ben, 'PUT', `/desk-series/${data.id}`, { deskId: 'P2', weekdays: [2], until: workday(10) })).status, 404)
    assert.equal((await call(ben, 'DELETE', `/desk-series/${data.id}`)).status, 404)
  })

  it('prüft Wochentage und Zeitraum', async () => {
    const bad = (body: object) => call(anna, 'POST', '/desk-series', { deskId: 'P1', ...body })
    assert.equal((await bad({ weekdays: [6], until: workday(5) })).status, 400)
    assert.equal((await bad({ weekdays: [], until: workday(5) })).status, 400)
    assert.equal((await bad({ weekdays: [1], until: addDays(todayBerlin(), -1) })).status, 400)
    assert.equal((await bad({ weekdays: [1], until: addDays(todayBerlin(), 200) })).status, 400)
  })
})
