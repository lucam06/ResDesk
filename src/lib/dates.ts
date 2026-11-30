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

export function isWeekend(isoDate: string): boolean {
  const day = atMinutes(isoDate, 0).getDay()
  return day === 0 || day === 6
}

export function addDays(isoDate: string, days: number): string {
  const d = atMinutes(isoDate, 0)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** Montag bis Freitag der Woche, in der der Tag liegt (Sa/So gehören zur Woche davor). */
export function workweek(isoDate: string): string[] {
  const offset = (atMinutes(isoDate, 0).getDay() + 6) % 7 // Mo = 0
  const monday = addDays(isoDate, -offset)
  return [0, 1, 2, 3, 4].map((i) => addDays(monday, i))
}

/** Kalenderwoche nach ISO 8601 */
export function isoWeek(isoDate: string): number {
  const thursday = atMinutes(addDays(isoDate, 3 - ((atMinutes(isoDate, 0).getDay() + 6) % 7)), 0)
  const jan1 = new Date(thursday.getFullYear(), 0, 1)
  return 1 + Math.floor(Math.round((thursday.getTime() - jan1.getTime()) / 86_400_000) / 7)
}

/** "Dienstag, 1. Dezember" (ohne Jahr) */
export function formatMedium(isoDate: string): string {
  return atMinutes(isoDate, 0).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
}

/** "Heute", "Morgen", "Gestern" oder leer */
export function relativeDay(isoDate: string): string {
  const t = today()
  if (isoDate === t) return 'Heute'
  if (isoDate === addDays(t, 1)) return 'Morgen'
  if (isoDate === addDays(t, -1)) return 'Gestern'
  return ''
}

/** "Mo" */
export function weekdayShort(isoDate: string): string {
  return atMinutes(isoDate, 0).toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '')
}

/** "30.11." */
export function dayMonth(isoDate: string): string {
  const d = atMinutes(isoDate, 0)
  return `${d.getDate()}.${d.getMonth() + 1}.`
}

/** "November 2026" bzw. "Nov.–Dez. 2026", wenn die Woche über einen Monatswechsel geht */
export function monthLabel(days: string[]): string {
  const first = atMinutes(days[0], 0)
  const last = atMinutes(days[days.length - 1], 0)
  if (first.getMonth() === last.getMonth()) {
    return first.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })
  }
  const short = (d: Date) => d.toLocaleDateString('de-DE', { month: 'short' })
  return `${short(first)}–${short(last)} ${last.getFullYear()}`
}

/** 90 → "1 Std 30 Min" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (!h) return `${m} Min`
  return m ? `${h} Std ${m} Min` : `${h} Std`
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
