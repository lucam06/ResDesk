import assert from 'node:assert/strict'
import { after, before, describe, it } from 'node:test'
import { call, member, session, sql } from './helpers.ts'

let admin: string
let user: string

before(async () => {
  admin = await member('chef@example.com', 'Chefin', { admin: true })
  user = await member('anna@example.com', 'Anna Beispiel')
})
after(() => sql.end())

describe('Verwaltung', () => {
  it('ist nur für Admins', async () => {
    assert.equal((await call(user, 'GET', '/admin/members')).status, 403)
    assert.equal((await call(user, 'PUT', '/admin/layout', { cols: 3, rows: 5 })).status, 403)
    assert.equal((await call(admin, 'GET', '/admin/members')).status, 200)
  })

  it('verwaltet Mitglieder', async () => {
    const add = await call(admin, 'POST', '/admin/members', { email: 'Neu@Example.com', displayName: 'Neu' })
    assert.equal(add.status, 201)
    assert.equal((await call(admin, 'POST', '/admin/members', { email: 'neu@example.com', displayName: 'X' })).status, 409)

    await call(admin, 'PATCH', '/admin/members/neu@example.com', { displayName: 'Neu Person', isAdmin: true })
    const list = (await call(admin, 'GET', '/admin/members')).data
    const neu = list.find((m: any) => m.email === 'neu@example.com')
    assert.equal(neu.display_name, 'Neu Person')
    assert.equal(neu.is_admin, true)

    assert.equal((await call(admin, 'DELETE', '/admin/members/neu@example.com')).status, 200)
  })

  it('schützt vor dem Aussperren der eigenen Person', async () => {
    assert.equal((await call(admin, 'PATCH', '/admin/members/chef@example.com', { isAdmin: false })).status, 400)
    assert.equal((await call(admin, 'DELETE', '/admin/members/chef@example.com')).status, 400)
  })

  it('setzt Passwörter zurück und meldet die Person ab', async () => {
    await call(user, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    const res = await call(admin, 'PATCH', '/admin/members/anna@example.com', { removePassword: true })
    assert.equal(res.status, 200)
    assert.equal((await call(user, 'GET', '/auth/me')).status, 401)
    user = await session('anna@example.com')
  })

  it('verwaltet Plätze', async () => {
    assert.equal((await call(admin, 'POST', '/admin/desks', { id: 'P9', name: 'Platz 9' })).status, 201)
    assert.equal((await call(admin, 'POST', '/admin/desks', { id: 'P9', name: 'Doppelt' })).status, 409)
    assert.equal((await call(admin, 'POST', '/admin/desks', { id: 'ungültig id', name: 'X' })).status, 400)
    assert.equal((await call(admin, 'PATCH', '/admin/desks/P9', { name: 'Stehplatz' })).status, 200)
    const desks = (await call(user, 'GET', '/resources')).data.desks
    const p9 = desks.find((d: any) => d.id === 'P9')
    assert.equal(p9.name, 'Stehplatz')
    assert.equal(p9.plan_col, null, 'neue Plätze sind noch nicht im Grundriss')
    assert.equal((await call(admin, 'DELETE', '/admin/desks/P9')).status, 200)
  })

  it('pflegt die Ausstattung von Plätzen', async () => {
    const res = await call(admin, 'PATCH', '/admin/desks/P2', { equipment: [' 2 Monitore ', 'Stehtisch', 'stehtisch'] })
    assert.equal(res.status, 200)
    const p2 = (await call(user, 'GET', '/resources')).data.desks.find((d: any) => d.id === 'P2')
    assert.deepEqual(p2.equipment, ['2 Monitore', 'Stehtisch'], 'getrimmt, ohne Dubletten')
    assert.equal(p2.name, 'Platz 2', 'Name bleibt unverändert')

    assert.equal((await call(admin, 'PATCH', '/admin/desks/P2', { equipment: ['x'.repeat(31)] })).status, 400)
    assert.equal((await call(admin, 'PATCH', '/admin/desks/P2', { equipment: Array(9).fill('a').map((a, i) => a + i) })).status, 400)
    assert.equal((await call(admin, 'PATCH', '/admin/rooms/silent', { equipment: ['Beamer'] })).status, 400)
    assert.equal((await call(admin, 'PATCH', '/admin/desks/GIBTSNICHT', { name: 'X' })).status, 404)
  })
})

describe('Grundriss', () => {
  const layout = (desks: object[], rooms: object[] = [], cols = 3, rows = 5) =>
    call(admin, 'PUT', '/admin/layout', { cols, rows, desks, rooms })

  it('speichert Positionen, Stuhlseite und Rastergröße', async () => {
    const res = await layout([{ id: 'P1', col: 1, row: 4, chair: 'left' }], [{ id: 'silent', col: 1, row: 1, span: 3 }], 4, 6)
    assert.equal(res.status, 200)
    const { data } = await call(user, 'GET', '/resources')
    assert.deepEqual(data.layout, { cols: 4, rows: 6 })
    const p1 = data.desks.find((d: any) => d.id === 'P1')
    assert.deepEqual([p1.plan_col, p1.plan_row, p1.chair], [1, 4, 'left'])
    assert.equal(data.rooms[0].plan_span, 3)
  })

  it('lehnt Überlappungen ab', async () => {
    const res = await layout([{ id: 'P1', col: 1, row: 2, chair: 'top' }], [{ id: 'silent', col: 1, row: 1, span: 2 }])
    assert.equal(res.status, 400)
    assert.match(res.data.error, /überlappt/)
  })

  it('lehnt Positionen außerhalb des Rasters ab', async () => {
    assert.equal((await layout([{ id: 'P1', col: 4, row: 1, chair: 'top' }])).status, 400)
    assert.equal((await layout([], [{ id: 'silent', col: 1, row: 4, span: 3 }])).status, 400)
    assert.equal((await layout([{ id: 'P1', col: 1, row: 1, chair: 'oben' }])).status, 400)
  })

  it('erlaubt Plätze ohne Position', async () => {
    assert.equal((await layout([{ id: 'P1', col: null, row: null, chair: 'top' }])).status, 200)
    const p1 = (await call(user, 'GET', '/resources')).data.desks.find((d: any) => d.id === 'P1')
    assert.equal(p1.plan_col, null)
  })
})
