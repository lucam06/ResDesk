// Alle Datumswerte arbeiten in der Ortszeit des Browsers (bei uns: Europe/Berlin).

const pad = (n: number) => String(n).padStart(2, '0')

/** Date → "YYYY-MM-DD" (Ortszeit) */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** "YYYY-MM-DD" + Minuten seit Mitternacht → Date (Ortszeit, sommerzeitsicher) */
export function atMinutes(isoDate: string, minutes: number): Date {
  const [y, m, d] = isoDate.split('-').map(Number)
  return new Date(y, m - 1, d, 0, minutes)
}

export function today(): string {
  return toISODate(new Date())
}

function isWeekend(isoDate: string): boolean {
  const day = atMinutes(isoDate, 0).getDay()
  return day === 0 || day === 6
}

/** Nächster bzw. vorheriger Werktag */
export function shiftWorkday(isoDate: string, direction: 1 | -1): string {
  const d = atMinutes(isoDate, 0)
  do {
    d.setDate(d.getDate() + direction)
  } while (isWeekend(toISODate(d)))
  return toISODate(d)
}

/** Heute oder – am Wochenende – der nächste Montag */
export function firstWorkday(): string {
  const t = today()
  return isWeekend(t) ? shiftWorkday(t, 1) : t
}

/** Minuten → "HH:MM" */
export function hhmm(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`
}

/** Zeitstempel → "HH:MM" (Ortszeit) */
export function timeOf(iso: string): string {
  const d = new Date(iso)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatLong(isoDate: string): string {
  return atMinutes(isoDate, 0).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}
