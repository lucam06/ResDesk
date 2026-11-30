// Kalenderdateien (iCalendar, RFC 5545) für Buchungen
import type { Row } from 'postgres'

export interface IcsEvent {
  uid: string
  summary: string
  description?: string
  /** Ganztägig: "YYYY-MM-DD"; sonst Zeitpunkt */
  start: string | Date
  end: string | Date
  cancelled?: boolean
}

const escape = (text: string) =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

const utc = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const dateOnly = (iso: string) => iso.replace(/-/g, '')

function nextDay(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** Zeilen über 75 Zeichen umbrechen (Fortsetzungszeilen beginnen mit Leerzeichen). */
function fold(line: string): string {
  const parts: string[] = []
  let rest = line
  while (rest.length > 74) {
    parts.push(rest.slice(0, 74))
    rest = ` ${rest.slice(74)}`
  }
  parts.push(rest)
  return parts.join('\r\n')
}

export function buildIcs(
  events: IcsEvent[],
  method: 'PUBLISH' | 'CANCEL' = 'PUBLISH',
  /** Für Kalender-Abos: Name des Kalenders und wie oft Kalender-Apps neu laden sollen */
  feed?: { name: string; refreshMinutes: number },
): string {
  const stamp = utc(new Date())
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ResDesk//Buchungen//DE',
    'CALSCALE:GREGORIAN',
    `METHOD:${method}`,
  ]
  if (feed) {
    lines.push(
      `X-WR-CALNAME:${escape(feed.name)}`,
      `REFRESH-INTERVAL;VALUE=DURATION:PT${feed.refreshMinutes}M`,
      `X-PUBLISHED-TTL:PT${feed.refreshMinutes}M`,
    )
  }
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.uid}`, `DTSTAMP:${stamp}`)
    if (typeof e.start === 'string') {
      lines.push(`DTSTART;VALUE=DATE:${dateOnly(e.start)}`, `DTEND;VALUE=DATE:${dateOnly(nextDay(e.start))}`)
      lines.push('TRANSP:TRANSPARENT') // ganztägiger Platz blockiert den Kalender nicht
    } else {
      lines.push(`DTSTART:${utc(e.start)}`, `DTEND:${utc(e.end as Date)}`)
    }
    lines.push(`SUMMARY:${escape(e.summary)}`)
    if (e.description) lines.push(`DESCRIPTION:${escape(e.description)}`)
    if (e.cancelled) lines.push('STATUS:CANCELLED', 'SEQUENCE:1')
    lines.push('END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.map(fold).join('\r\n') + '\r\n'
}

export const deskEvent = (b: Row): IcsEvent => ({
  uid: `desk-${b.id}@resdesk`,
  summary: `ResDesk: ${b.desk_name}`,
  description: 'Arbeitsplatz ganztägig gebucht',
  start: b.day,
  end: b.day,
})

export const roomEvent = (b: Row): IcsEvent => ({
  uid: `room-${b.id}@resdesk`,
  summary: `ResDesk: ${b.room_name}`,
  start: new Date(b.starts_at),
  end: new Date(b.ends_at),
})
