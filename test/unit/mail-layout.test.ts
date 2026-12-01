// Gestaltung der Mails (ohne Datenbank)
import assert from 'node:assert/strict'
import { afterEach, describe, it } from 'node:test'
import { config } from '../../server/config.ts'
import { renderMail } from '../../server/mail-layout.ts'

afterEach(() => {
  config.appUrl = null
})

describe('Mail-Layout', () => {
  it('liefert HTML und eine lesbare Klartext-Fassung', () => {
    config.appUrl = 'https://resdesk.example.com'
    const { text, html } = renderMail({
      title: 'Platz gebucht',
      greeting: 'Hallo Anna,',
      paragraphs: ['deine Buchung ist bestätigt.'],
      facts: [
        ['Platz', 'Platz 3'],
        ['Tag', 'Dienstag, 2. Dezember'],
      ],
      button: 'Zu ResDesk',
      note: 'Hinweis.',
    })
    assert.match(html, /^<!DOCTYPE html>/)
    assert.match(html, /<h1[^>]*>Platz gebucht<\/h1>/)
    assert.match(html, /href="https:\/\/resdesk\.example\.com\/"/)
    assert.equal(
      text,
      'Hallo Anna,\n\ndeine Buchung ist bestätigt.\n\nPlatz: Platz 3\nTag: Dienstag, 2. Dezember\n\nZu ResDesk: https://resdesk.example.com/\n\nHinweis.',
    )
  })

  it('zeigt den Anmeldecode in zwei Hälften, ohne Leerzeichen dazwischen (Kopieren!)', () => {
    const { text, html } = renderMail({ title: 'Code', code: '12345678' })
    assert.match(text, /^12345678$/)
    assert.match(html, />1234<\/span><span[^>]*>5678<\/span>/, 'direkt aneinander, nur optisch getrennt')
    assert.doesNotMatch(html, /1234 5678/)
  })

  it('lässt den Knopf weg, wenn APP_URL fehlt', () => {
    const { text, html } = renderMail({ title: 'Test', button: 'Zu ResDesk' })
    assert.doesNotMatch(html, /Zu ResDesk/)
    assert.doesNotMatch(text, /Zu ResDesk/)
  })

  it('maskiert Namen und Texte im HTML (kein eingeschleustes HTML)', () => {
    const evil = '<img src=x onerror=alert(1)> & "Anna"'
    const { html } = renderMail({
      title: 'Test',
      greeting: `Hallo ${evil},`,
      facts: [['Platz', evil]],
      items: [evil],
    })
    assert.doesNotMatch(html, /<img/)
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt; &amp; &quot;Anna&quot;/)
  })
})
