// Reine Funktionen aus Frontend und Backend (ohne Datenbank)
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildIcs } from '../../server/ics.ts'
import { floorBox, rowTemplate, usedRows } from '../../src/lib/floorplan.ts'
import {
  addDays,
  formatDuration,
  isoWeek,
  isWeekend,
  shiftWorkday,
  workweek,
} from '../../src/lib/dates.ts'

describe('Datumsfunktionen', () => {
  it('berechnet die ISO-Kalenderwoche', () => {
    assert.equal(isoWeek('2026-12-01'), 49)
    assert.equal(isoWeek('2027-01-01'), 53) // Freitag gehört noch zur KW 53 von 2026
    assert.equal(isoWeek('2027-01-04'), 1)
    assert.equal(isoWeek('2026-01-01'), 1)
  })

  it('liefert Mo–Fr der Woche (Wochenende gehört zur Woche davor)', () => {
    assert.deepEqual(workweek('2026-12-03'), ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    assert.equal(workweek('2026-12-06')[0], '2026-11-30')
  })

  it('springt über Wochenenden', () => {
    assert.equal(shiftWorkday('2026-12-04', 1), '2026-12-07')
    assert.equal(shiftWorkday('2026-12-07', -1), '2026-12-04')
    assert.ok(isWeekend('2026-12-05'))
    assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  })

  it('übersteht die Zeitumstellung', () => {
    assert.equal(addDays('2026-03-28', 1), '2026-03-29')
    assert.equal(addDays('2026-03-29', 1), '2026-03-30')
    assert.equal(addDays('2026-10-25', 1), '2026-10-26')
  })

  it('formatiert Dauern', () => {
    assert.equal(formatDuration(45), '45 Min')
    assert.equal(formatDuration(60), '1 Std')
    assert.equal(formatDuration(135), '2 Std 15 Min')
  })
})

describe('Grundriss-Hilfen', () => {
  it('macht leere Zeilen zum schmalen Gang', () => {
    const used = usedRows([{ col: 1, row: 1, span: 2 }, { col: 2, row: 4 }])
    assert.deepEqual([...used].sort(), [1, 2, 4])
    assert.equal(rowTemplate(4, used, 'G'), 'auto auto G auto')
  })

  it('umschließt alle platzierten Plätze', () => {
    assert.deepEqual(
      floorBox([
        { col: 2, row: 1 },
        { col: 3, row: 5 },
        { col: null, row: null },
      ]),
      { gridColumn: '2 / 4', gridRow: '1 / 6' },
    )
    assert.equal(floorBox([{ col: null, row: null }]), null)
  })
})

describe('Kalenderdateien', () => {
  it('erzeugt gültige ganztägige und zeitgebundene Termine', () => {
    const ics = buildIcs([
      { uid: 'a@resdesk', summary: 'Platz 1; Fenster, links', start: '2026-12-31', end: '2026-12-31' },
      {
        uid: 'b@resdesk',
        summary: 'Raum',
        start: new Date('2026-12-01T08:00:00Z'),
        end: new Date('2026-12-01T09:30:00Z'),
      },
    ])
    assert.match(ics, /^BEGIN:VCALENDAR\r\n/)
    assert.match(ics, /DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101/)
    assert.match(ics, /SUMMARY:Platz 1\\; Fenster\\, links/)
    assert.match(ics, /DTSTART:20261201T080000Z\r\nDTEND:20261201T093000Z/)
  })

  it('bricht lange Zeilen nach 75 Zeichen um', () => {
    const ics = buildIcs([{ uid: 'x', summary: 'A'.repeat(200), start: '2026-12-01', end: '2026-12-01' }])
    for (const line of ics.split('\r\n')) assert.ok(line.length <= 75, `zu lang: ${line.length}`)
  })
})
