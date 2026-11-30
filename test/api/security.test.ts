import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { call, member, sql, workday } from './helpers.ts'

let anna: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
})
after(() => sql.end())

const book = (headers: Record<string, string>) =>
  call(anna, 'POST', '/desk-bookings', { deskId: 'P1', day: workday(3) }, { headers })

describe('Herkunftsprüfung', () => {
  it('lehnt schreibende Anfragen von fremden Seiten ab', async () => {
    const foreign = await book({ Origin: 'https://boese.example', Host: 'resdesk.firma.de' })
    assert.equal(foreign.status, 403)
    const crossSite = await book({ 'Sec-Fetch-Site': 'cross-site' })
    assert.equal(crossSite.status, 403)
  })

  it('erlaubt Anfragen der eigenen Seite und ohne Origin', async () => {
    const own = await book({ Origin: 'https://resdesk.firma.de', Host: 'resdesk.firma.de' })
    assert.equal(own.status, 201)
    await call(anna, 'DELETE', `/desk-bookings/${own.data.id}`)

    const proxied = await book({
      Origin: 'https://resdesk.firma.de',
      Host: 'app:3000',
      'X-Forwarded-Host': 'resdesk.firma.de',
    })
    assert.equal(proxied.status, 201, 'hinter einem Proxy zählt X-Forwarded-Host')
  })

  it('lässt lesende Anfragen unberührt', async () => {
    const res = await call(anna, 'GET', '/resources', undefined, { headers: { 'Sec-Fetch-Site': 'cross-site' } })
    assert.equal(res.status, 200)
  })
})

describe('Begrenzung pro Absender', () => {
  it('begrenzt das Anfordern von Codes', async () => {
    const ip = '192.0.2.10'
    for (let i = 0; i < 10; i++) {
      const res = await call(null, 'POST', '/auth/request-code', { email: `x${i}@example.com` }, { ip })
      assert.equal(res.status, 200)
    }
    const blocked = await call(null, 'POST', '/auth/request-code', { email: 'y@example.com' }, { ip })
    assert.equal(blocked.status, 429)
    assert.ok(Number(blocked.headers.get('retry-after')) > 0)

    const otherIp = await call(null, 'POST', '/auth/request-code', { email: 'y@example.com' }, { ip: '192.0.2.11' })
    assert.equal(otherIp.status, 200, 'andere Absender sind nicht betroffen')
  })
})

describe('Sicherheits-Header', () => {
  it('setzt die üblichen Schutz-Header', async () => {
    const res = await call(anna, 'GET', '/auth/me')
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN')
    assert.ok(res.headers.get('referrer-policy'))
  })
})
