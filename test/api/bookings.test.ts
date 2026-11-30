import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { addDays, at, call, clearBookings, member, saturday, sql, todayBerlin, workday } from './helpers.ts'

let anna: string
let ben: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  ben = await member('ben@example.com', 'Ben Muster')
})
beforeEach(clearBookings)
after(() => sql.end())

describe('Zugriff', () => {
  it('verlangt eine Anmeldung', async () => {
    assert.equal((await call(null, 'GET', '/resources')).status, 401)
    assert.equal((await call('resdesk_session=falsch', 'GET', '/resources')).status, 401)
  })

  it('liefert Plätze, Räume und Grundriss', async () => {
    const res = await call(anna, 'GET', '/resources')
    assert.equal(res.status, 200)
    assert.equal(res.data.desks.length, 8)
    assert.equal(res.data.rooms[0].id, 'silent')
    assert.deepEqual(res.data.layout, { cols: 3, rows: 5 })
    assert.equal(res.data.desks.find((d: any) => d.id === 'P1').plan_col, 2)
  })
})

describe('Arbeitsplätze', () => {
  const day = workday(1)

  it('bucht einen freien Platz', async () => {
    const res = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    assert.equal(res.status, 201)
    const list = await call(ben, 'GET', `/bookings?day=${day}`)
    assert.equal(list.data.desks.length, 1)
    assert.equal(list.data.desks[0].user_name, 'Anna Beispiel')
    assert.equal(list.data.desks[0].mine, false)
  })

  it('verhindert Doppelbuchungen eines Platzes', async () => {
    await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    const res = await call(ben, 'POST', '/desk-bookings', { deskId: 'P1', day })
    assert.equal(res.status, 409)
    assert.match(res.data.error, /von jemand anderem gebucht/)
  })

  it('erlaubt nur einen Platz pro Person und Tag', async () => {
    await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    const res = await call(anna, 'POST', '/desk-bookings', { deskId: 'P2', day })
    assert.equal(res.status, 409)
    assert.match(res.data.error, /schon einen Platz/)
  })

  it('lehnt Wochenende, Vergangenheit und Unsinn ab', async () => {
    assert.equal((await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: saturday() })).status, 400)
    const yesterday = addDays(todayBerlin(), -1)
    assert.equal((await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: yesterday })).status, 400)
    assert.equal((await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: '2026-02-30' })).status, 400)
    assert.equal((await call(anna, 'POST', '/desk-bookings', { deskId: 'X9', day })).status, 409)
  })

  it('lässt nur eigene Buchungen stornieren', async () => {
    const { data } = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    assert.equal((await call(ben, 'DELETE', `/desk-bookings/${data.id}`)).status, 404)
    assert.equal((await call(anna, 'DELETE', `/desk-bookings/${data.id}`)).status, 200)
    assert.equal((await call(anna, 'GET', `/bookings?day=${day}`)).data.desks.length, 0)
  })
})

describe('Raum', () => {
  const day = workday(1)

  it('bucht im Viertelstundenraster und verhindert Überschneidungen', async () => {
    const first = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:00'),
      endsAt: at(day, '10:00'),
    })
    assert.equal(first.status, 201)

    const overlap = await call(ben, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:45'),
      endsAt: at(day, '10:30'),
    })
    assert.equal(overlap.status, 409)

    const adjacent = await call(ben, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '10:00'),
      endsAt: at(day, '10:15'),
    })
    assert.equal(adjacent.status, 201, 'direkt anschließend ist erlaubt')
  })

  it('lehnt ungültige Zeiträume ab', async () => {
    const odd = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:10'),
      endsAt: at(day, '10:00'),
    })
    assert.equal(odd.status, 409)
    assert.match(odd.data.error, /Viertelstunden/)

    const reversed = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '11:00'),
      endsAt: at(day, '10:00'),
    })
    assert.equal(reversed.status, 409)

    const weekend = await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(saturday(), '09:00'),
      endsAt: at(saturday(), '10:00'),
    })
    assert.equal(weekend.status, 400)
  })
})

describe('Übersichten', () => {
  it('zählt Belegung und eigene Buchungen pro Tag', async () => {
    const day = workday(1)
    await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    await call(ben, 'POST', '/desk-bookings', { deskId: 'P2', day })
    await call(anna, 'POST', '/room-bookings', {
      roomId: 'silent',
      startsAt: at(day, '09:00'),
      endsAt: at(day, '09:30'),
    })

    const overview = await call(anna, 'GET', `/overview?from=${day}&to=${day}`)
    assert.deepEqual(overview.data.desks, [{ day, booked: 2, my_desk: 'Platz 1' }])
    assert.deepEqual(overview.data.rooms, [{ day, mine: 1 }])

    const presence = await call(ben, 'GET', `/presence?from=${day}&to=${day}`)
    assert.equal(presence.data.length, 2)
    assert.equal(presence.data.find((p: any) => p.mine).desk_name, 'Platz 2')
  })

  it('begrenzt den Zeitraum', async () => {
    const res = await call(anna, 'GET', `/overview?from=${todayBerlin()}&to=${addDays(todayBerlin(), 40)}`)
    assert.equal(res.status, 400)
  })

  it('liefert eigene Buchungen auch als Kalenderdatei', async () => {
    await call(anna, 'POST', '/desk-bookings', { deskId: 'P3', day: workday(2) })
    const ics = await call(anna, 'GET', '/my-bookings.ics')
    assert.equal(ics.status, 200)
    assert.match(ics.headers.get('content-type')!, /text\/calendar/)
    assert.match(ics.text, /BEGIN:VEVENT/)
    assert.match(ics.text, /SUMMARY:ResDesk: Platz 3/)
    assert.match(ics.text, /\r\n/)
  })
})
