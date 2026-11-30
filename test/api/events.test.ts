import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { app, call, member, sql, workday } from './helpers.ts'

let anna: string
let admin: string

before(async () => {
  anna = await member('anna@example.com', 'Anna Beispiel')
  admin = await member('chef@example.com', 'Chefin', { admin: true })
})
after(() => sql.end())

/** Öffnet den Ereigniskanal und liefert eine Funktion, die auf das nächste "change" wartet */
async function openEvents(cookie: string) {
  const abort = new AbortController()
  const res = await app.request('/api/events', { headers: { Cookie: cookie }, signal: abort.signal })
  assert.equal(res.status, 200)
  assert.match(res.headers.get('content-type')!, /text\/event-stream/)
  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  async function next(event: string, timeoutMs = 2000): Promise<any> {
    const deadline = Date.now() + timeoutMs
    while (Date.now() < deadline) {
      const match = buffer.match(new RegExp(`event: ${event}\\ndata: (.*)\\n\\n`))
      if (match) {
        buffer = buffer.slice(buffer.indexOf(match[0]) + match[0].length)
        return match[1] ? JSON.parse(match[1]) : null
      }
      const chunk = await Promise.race([
        reader.read(),
        new Promise<null>((r) => setTimeout(() => r(null), deadline - Date.now())),
      ])
      if (!chunk || chunk.done) break
      buffer += decoder.decode(chunk.value, { stream: true })
    }
    throw new Error(`Kein Ereignis "${event}" erhalten`)
  }

  await next('ready')
  return { next, close: () => abort.abort() }
}

describe('Live-Aktualisierung', () => {
  it('verlangt eine Anmeldung', async () => {
    assert.equal((await call(null, 'GET', '/events')).status, 401)
  })

  it('meldet Buchungen mit dem betroffenen Tag', async () => {
    const stream = await openEvents(anna)
    const day = workday(2)
    const booked = await call(anna, 'POST', '/desk-bookings', { deskId: 'P4', day })
    assert.deepEqual(await stream.next('change'), { kind: 'desks', days: [day] })

    await call(anna, 'DELETE', `/desk-bookings/${booked.data.id}`)
    assert.deepEqual(await stream.next('change'), { kind: 'desks', days: [day] })
    stream.close()
  })

  it('meldet Änderungen der Verwaltung', async () => {
    const stream = await openEvents(anna)
    await call(admin, 'PATCH', '/admin/desks/P1', { name: 'Fensterplatz' })
    assert.deepEqual(await stream.next('change'), { kind: 'resources' })
    stream.close()
  })
})
