export const TIME_ZONE = 'Europe/Berlin'

/** Heutiges Datum in Berlin als "YYYY-MM-DD" – unabhängig von der Zeitzone des Servers. */
export function todayBerlin(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date())
}

export function isISODate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
}

export function parseTimestamp(value: unknown): Date | null {
  if (typeof value !== 'string') return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Sa/So? (ISO-Datum, kalendarisch – unabhängig von Zeitzonen) */
export function isWeekendDay(isoDate: string): boolean {
  const dow = new Date(`${isoDate}T12:00:00Z`).getUTCDay()
  return dow === 0 || dow === 6
}

/** Datum eines Zeitpunkts in Berlin als "YYYY-MM-DD" */
export const berlinDate = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(d)

export const formatDay = (isoDate: string) =>
  new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })

export const formatTime = (d: Date) =>
  d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: TIME_ZONE })

/** ISO-Datum + n Tage (kalendarisch) */
export function addDaysISO(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** Wochentag eines ISO-Datums: 1 = Montag … 7 = Sonntag */
export function isoWeekday(isoDate: string): number {
  return new Date(`${isoDate}T12:00:00Z`).getUTCDay() || 7
}
