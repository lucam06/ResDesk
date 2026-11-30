import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { call, clearBookings, member, outbox, sql, workday } from './helpers.ts'

let anna: string
let ben: string
let cleo: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  ben = await member('ben@example.com', 'Ben Muster')
  cleo = await member('cleo@example.com', 'Cleo Test')
})
beforeEach(async () => {
  await clearBookings()
  await sql`truncate desk_watches`
})
after(() => sql.end())

/** Kurz warten: die Benachrichtigung läuft nach der Antwort im Hintergrund */
const settle = () => new Promise((r) => setTimeout(r, 150))
const mailsTo = (email: string) => outbox.filter((m) => m.to === email)

describe('Benachrichtigen, wenn frei', () => {
  it('meldet einen frei gewordenen Platz einmalig', async () => {
    const day = workday(1)
    const booking = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    const watch = await call(ben, 'POST', '/desk-watches', { day, deskId: 'P1' })
    assert.equal(watch.status, 201)
    assert.deepEqual((await call(ben, 'GET', `/bookings?day=${day}`)).data.watches, [{ id: watch.data.id, desk_id: 'P1' }])

    await call(anna, 'DELETE', `/desk-bookings/${booking.data.id}`)
    await settle()
    assert.equal(mailsTo('ben@example.com').length, 1)
    assert.match(mailsTo('ben@example.com')[0].subject, /Frei: Platz 1/)
    assert.equal((await call(ben, 'GET', '/desk-watches')).data.length, 0, 'einmalig')
  })

  it('meldet bei „irgendein Platz“ jeden frei gewordenen Platz', async () => {
    const day = workday(2)
    const booking = await call(anna, 'POST', '/desk-bookings', { deskId: 'P4', day })
    await call(ben, 'POST', '/desk-watches', { day, deskId: null })
    await call(anna, 'DELETE', `/desk-bookings/${booking.data.id}`)
    await settle()
    assert.match(mailsTo('ben@example.com')[0].subject, /Platz 4/)
  })

  it('benachrichtigt niemanden, der inzwischen einen Platz hat', async () => {
    const day = workday(1)
    const booking = await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day })
    await call(ben, 'POST', '/desk-watches', { day, deskId: 'P1' })
    await call(ben, 'POST', '/desk-bookings', { deskId: 'P2', day })
    await call(anna, 'DELETE', `/desk-bookings/${booking.data.id}`)
    await settle()
    assert.equal(mailsTo('ben@example.com').length, 0)
  })

  it('meldet frei gewordene Tage beim Beenden einer Serie', async () => {
    const day = workday(3)
    const s = await call(anna, 'POST', '/desk-series', { deskId: 'P2', weekdays: [1, 2, 3, 4, 5], until: day })
    await call(cleo, 'POST', '/desk-watches', { day, deskId: 'P2' })
    await call(anna, 'DELETE', `/desk-series/${s.data.id}`)
    await settle()
    assert.equal(mailsTo('cleo@example.com').length, 1)
  })

  it('prüft Anfragen', async () => {
    const day = workday(1)
    await call(cleo, 'POST', '/desk-bookings', { deskId: 'P7', day })
    const own = await call(cleo, 'POST', '/desk-watches', { day, deskId: 'P1' })
    assert.equal(own.status, 400, 'wer schon einen Platz hat, braucht keine Benachrichtigung')

    const watch = await call(ben, 'POST', '/desk-watches', { day, deskId: 'P1' })
    assert.equal((await call(anna, 'DELETE', `/desk-watches/${watch.data.id}`)).status, 404, 'fremde')
    assert.equal((await call(ben, 'DELETE', `/desk-watches/${watch.data.id}`)).status, 200)
  })
})
