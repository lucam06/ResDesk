import assert from 'node:assert/strict'
import { after, before, beforeEach, describe, it } from 'node:test'
import { call, cookieFrom, member, outbox, session, sql } from './helpers.ts'
import { codeMailLimiter } from '../../server/auth.ts'

const EMAIL = 'anna@example.com'

before(() => member(EMAIL, 'Anna Beispiel'))
beforeEach(async () => {
  await sql`truncate login_codes`
  await sql`update members set password_hash = null, failed_logins = 0, login_locked_until = null`
  outbox.length = 0
  codeMailLimiter.reset()
})
after(() => sql.end())

const codeFromOutbox = () => outbox.at(-1)?.subject.match(/(\d{8})/)?.[1]

describe('Anmeldung per Code', () => {
  it('schickt nur freigeschalteten Personen einen Code – ohne das zu verraten', async () => {
    const unknown = await call(null, 'POST', '/auth/request-code', { email: 'fremd@example.com' })
    assert.equal(unknown.status, 200)
    assert.equal(outbox.length, 0)

    const known = await call(null, 'POST', '/auth/request-code', { email: 'Anna@Example.com' })
    assert.equal(known.status, 200)
    assert.deepEqual(known.data, unknown.data, 'gleiche Antwort für Mitglied und Fremde')
    assert.equal(outbox.length, 1)
    assert.equal(outbox[0].to, EMAIL)
  })

  it('meldet mit gültigem Code an und lehnt falsche Codes ab', async () => {
    await call(null, 'POST', '/auth/request-code', { email: EMAIL })
    const code = codeFromOutbox()!

    const wrong = await call(null, 'POST', '/auth/verify', { email: EMAIL, code: '00000000' })
    assert.equal(wrong.status, 400)

    const ok = await call(null, 'POST', '/auth/verify', { email: EMAIL, code })
    assert.equal(ok.status, 200)
    const cookie = cookieFrom(ok)
    assert.ok(cookie)
    assert.equal((await call(cookie, 'GET', '/auth/me')).data.email, EMAIL)

    const reused = await call(null, 'POST', '/auth/verify', { email: EMAIL, code })
    assert.equal(reused.status, 400, 'ein Code gilt nur einmal')
  })

  it('akzeptiert einen Code mit mitkopiertem Leerzeichen', async () => {
    await call(null, 'POST', '/auth/request-code', { email: EMAIL })
    const code = codeFromOutbox()!
    const res = await call(null, 'POST', '/auth/verify', { email: EMAIL, code: ` ${code.slice(0, 4)} ${code.slice(4)} ` })
    assert.equal(res.status, 200)
  })

  it('sendet innerhalb einer Minute keinen neuen Code', async () => {
    await call(null, 'POST', '/auth/request-code', { email: EMAIL })
    await call(null, 'POST', '/auth/request-code', { email: EMAIL })
    assert.equal(outbox.length, 1)
  })

  it('schickt pro Adresse höchstens 5 Codes pro Stunde – auch bei wechselnden Absendern', async () => {
    for (let i = 0; i < 8; i++) {
      await sql`truncate login_codes` // Mindestabstand von 1 Minute hier ausklammern
      const res = await call(null, 'POST', '/auth/request-code', { email: EMAIL }, { ip: `192.0.2.${100 + i}` })
      assert.equal(res.status, 200, 'die Antwort bleibt gleich, nur die Mail bleibt aus')
    }
    assert.equal(outbox.length, 5)
  })

  it('sperrt einen Code nach 5 Fehlversuchen', async () => {
    await call(null, 'POST', '/auth/request-code', { email: EMAIL })
    const code = codeFromOutbox()!
    for (let i = 0; i < 5; i++) await call(null, 'POST', '/auth/verify', { email: EMAIL, code: '11111111' })
    const res = await call(null, 'POST', '/auth/verify', { email: EMAIL, code })
    assert.equal(res.status, 400)
  })

  it('beendet die Sitzung beim Abmelden', async () => {
    const cookie = await session(EMAIL)
    await call(cookie, 'POST', '/auth/logout')
    assert.equal((await call(cookie, 'GET', '/auth/me')).status, 401)
  })
})

describe('Anmeldung per Passwort', () => {
  it('erfordert ein ausreichend langes Passwort', async () => {
    const cookie = await session(EMAIL)
    const res = await call(cookie, 'PUT', '/auth/password', { password: 'kurz' })
    assert.equal(res.status, 400)
  })

  it('meldet mit Passwort an, nicht mit falschem', async () => {
    const cookie = await session(EMAIL)
    assert.equal((await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })).status, 200)
    assert.equal((await call(cookie, 'GET', '/auth/me')).data.has_password, true)

    const wrong = await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'falsch-falsch' })
    assert.equal(wrong.status, 400)

    const ok = await call(null, 'POST', '/auth/login', { email: 'ANNA@example.com', password: 'ein-gutes-passwort' })
    assert.equal(ok.status, 200)
    assert.ok(cookieFrom(ok))
  })

  it('verrät nicht, ob es das Konto gibt', async () => {
    const unknown = await call(null, 'POST', '/auth/login', { email: 'fremd@example.com', password: 'egal-egal-egal' })
    const noPassword = await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'egal-egal-egal' })
    assert.equal(unknown.status, 400)
    assert.deepEqual(unknown.data, noPassword.data)
  })

  it('sperrt nach 5 Fehlversuchen – auch für das richtige Passwort', async () => {
    const cookie = await session(EMAIL)
    await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    for (let i = 0; i < 5; i++) await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'falsch-falsch' })
    const res = await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'ein-gutes-passwort' })
    assert.equal(res.status, 429)
  })

  it('beginnt nach abgelaufener Sperre neu zu zählen', async () => {
    const cookie = await session(EMAIL)
    await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    await sql`update members set failed_logins = 5, login_locked_until = now() - interval '1 minute' where email = ${EMAIL}`
    await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'falsch-falsch' })
    const ok = await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'ein-gutes-passwort' })
    assert.equal(ok.status, 200, 'ein einzelner Fehlversuch sperrt nicht sofort wieder')
  })

  it('verlangt beim Ändern das aktuelle Passwort und meldet andere Geräte ab', async () => {
    const cookie = await session(EMAIL)
    const other = await session(EMAIL)
    await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    assert.equal((await call(other, 'GET', '/auth/me')).status, 401, 'andere Sitzung beendet')

    const withoutCurrent = await call(cookie, 'PUT', '/auth/password', { password: 'noch-ein-passwort' })
    assert.equal(withoutCurrent.status, 400)

    const withCurrent = await call(cookie, 'PUT', '/auth/password', {
      currentPassword: 'ein-gutes-passwort',
      password: 'noch-ein-passwort',
    })
    assert.equal(withCurrent.status, 200)
    assert.equal((await call(cookie, 'GET', '/auth/me')).status, 200, 'eigene Sitzung bleibt')
  })

  it('lässt das Passwort entfernen', async () => {
    const cookie = await session(EMAIL)
    await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    await call(cookie, 'DELETE', '/auth/password')
    const res = await call(null, 'POST', '/auth/login', { email: EMAIL, password: 'ein-gutes-passwort' })
    assert.equal(res.status, 400)
  })

  it('speichert nur einen scrypt-Hash', async () => {
    const cookie = await session(EMAIL)
    await call(cookie, 'PUT', '/auth/password', { password: 'ein-gutes-passwort' })
    const [row] = await sql`select password_hash from members where email = ${EMAIL}`
    assert.match(row.password_hash, /^scrypt\$/)
    assert.doesNotMatch(row.password_hash, /ein-gutes-passwort/)
  })
})
