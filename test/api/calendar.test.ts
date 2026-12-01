import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { call, member, sql, workday } from './helpers.ts'

let anna: string
let ben: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  ben = await member('ben@example.com', 'Ben Muster')
})
after(() => sql.end())

describe('Kalender-Abo', () => {
  it('liefert die eigenen Buchungen ohne Anmeldung über den Schlüssel', async () => {
    assert.deepEqual((await call(anna, 'GET', '/calendar-feed')).data, { token: null })
    const { data } = await call(anna, 'POST', '/calendar-feed')
    assert.ok(data.token.length >= 30)

    await call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: workday(1) })
    await call(ben, 'POST', '/desk-bookings', { deskId: 'P2', day: workday(1) })

    const feed = await call(null, 'GET', `/calendar/${data.token}.ics`)
    assert.equal(feed.status, 200)
    assert.match(feed.headers.get('content-type')!, /text\/calendar/)
    assert.match(feed.text, /X-WR-CALNAME:ResDesk/)
    assert.match(feed.text, /REFRESH-INTERVAL;VALUE=DURATION:PT60M/)
    assert.match(feed.text, /SUMMARY:ResDesk: Platz 1/)
    assert.doesNotMatch(feed.text, /Platz 2/, 'keine fremden Buchungen')
  })

  it('macht die alte Adresse beim Neuerzeugen ungültig', async () => {
    const old = (await call(anna, 'GET', '/calendar-feed')).data.token
    const fresh = (await call(anna, 'POST', '/calendar-feed')).data.token
    assert.notEqual(old, fresh)
    assert.equal((await call(null, 'GET', `/calendar/${old}.ics`)).status, 404)
    assert.equal((await call(null, 'GET', `/calendar/${fresh}.ics`)).status, 200)
  })

  it('lässt sich beenden', async () => {
    const token = (await call(anna, 'GET', '/calendar-feed')).data.token
    await call(anna, 'DELETE', '/calendar-feed')
    assert.equal((await call(null, 'GET', `/calendar/${token}.ics`)).status, 404)
    assert.equal((await call(null, 'GET', '/calendar/kurz.ics')).status, 404)
  })
})
