// Buchungsregeln (unter Verwaltung → Regeln einstellbar), gespeichert in settings('rules')
import { addDaysISO, isWeekendDay, todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { holidayOn, isState, type State } from './holidays.ts'

export interface Rules {
  /** Wie viele Tage im Voraus gebucht werden darf (null = unbegrenzt) */
  maxDaysAhead: number | null
  /** Längste Raumbuchung am Stück in Minuten (null = unbegrenzt) */
  maxRoomMinutes: number | null
  /** Feiertage dieses Bundeslands sind gesperrt (null = keine) */
  holidayState: State | null
  /** Plätze ohne Check-in werden um checkInUntil freigegeben */
  checkInRequired: boolean
  /** Uhrzeit "HH:MM" (Berlin), bis zu der eingecheckt werden muss */
  checkInUntil: string
}

export const DEFAULT_RULES: Rules = {
  maxDaysAhead: null,
  maxRoomMinutes: null,
  holidayState: null,
  checkInRequired: false,
  checkInUntil: '10:00',
}

export async function getRules(): Promise<Rules> {
  const [row] = await sql<{ value: Partial<Rules> }[]>`select value from settings where key = 'rules'`
  return { ...DEFAULT_RULES, ...(row?.value ?? {}) }
}

/** Prüft und normalisiert Regeln aus einer Anfrage; liefert Rules oder eine Fehlermeldung */
export function parseRules(body: Record<string, unknown>): Rules | string {
  const optionalInt = (v: unknown, min: number, max: number) =>
    v === null || v === undefined || v === '' ? null : Number.isInteger(v) && (v as number) >= min && (v as number) <= max ? (v as number) : NaN

  const maxDaysAhead = optionalInt(body.maxDaysAhead, 1, 365)
  if (Number.isNaN(maxDaysAhead)) return 'Vorausbuchung: 1–365 Tage oder leer (unbegrenzt).'
  const maxRoomMinutes = optionalInt(body.maxRoomMinutes, 15, 720)
  if (Number.isNaN(maxRoomMinutes) || (maxRoomMinutes !== null && maxRoomMinutes % 15 !== 0)) {
    return 'Raumdauer: Vielfaches von 15 Minuten (15–720) oder leer (unbegrenzt).'
  }
  const holidayState = body.holidayState === undefined || body.holidayState === null || body.holidayState === '' ? null : body.holidayState
  if (holidayState !== null && !isState(holidayState)) return 'Unbekanntes Bundesland.'
  const checkInRequired = body.checkInRequired === true
  const checkInUntil = body.checkInUntil ?? DEFAULT_RULES.checkInUntil
  if (typeof checkInUntil !== 'string' || !/^(0[6-9]|1[0-6]):(00|15|30|45)$/.test(checkInUntil)) {
    return 'Check-in-Frist: Uhrzeit zwischen 06:00 und 16:45 im Viertelstundenraster.'
  }
  return { maxDaysAhead, maxRoomMinutes, holidayState, checkInRequired, checkInUntil }
}

export async function saveRules(rules: Rules) {
  await sql`
    insert into settings (key, value) values ('rules', ${sql.json(rules as never)})
    on conflict (key) do update set value = excluded.value`
}

/** Letzter buchbarer Tag (oder null = unbegrenzt) */
export const lastBookableDay = (rules: Rules) =>
  rules.maxDaysAhead === null ? null : addDaysISO(todayBerlin(), rules.maxDaysAhead)

/**
 * Warum an diesem Tag nicht gebucht werden kann – oder null, wenn alles passt.
 * Gilt für Plätze und Räume gleichermaßen.
 */
export function dayProblem(day: string, rules: Rules): string | null {
  if (day < todayBerlin()) return 'Vergangene Tage können nicht gebucht werden.'
  if (isWeekendDay(day)) return 'Am Wochenende kann nicht gebucht werden.'
  const last = lastBookableDay(rules)
  if (last && day > last) return `Buchungen sind höchstens ${rules.maxDaysAhead} Tage im Voraus möglich.`
  const holiday = holidayOn(day, rules.holidayState)
  if (holiday) return `${holiday} ist ein Feiertag – an Feiertagen kann nicht gebucht werden.`
  return null
}
