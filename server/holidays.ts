// Gesetzliche Feiertage in Deutschland, je Bundesland – ohne externe Quelle berechnet.
// Nicht enthalten sind Feiertage, die nur in einzelnen Gemeinden gelten (z. B. Mariä Himmelfahrt in
// Teilen Bayerns, Fronleichnam in Teilen Sachsens/Thüringens, Augsburger Friedensfest).

export const STATES = {
  BW: 'Baden-Württemberg',
  BY: 'Bayern',
  BE: 'Berlin',
  BB: 'Brandenburg',
  HB: 'Bremen',
  HH: 'Hamburg',
  HE: 'Hessen',
  MV: 'Mecklenburg-Vorpommern',
  NI: 'Niedersachsen',
  NW: 'Nordrhein-Westfalen',
  RP: 'Rheinland-Pfalz',
  SL: 'Saarland',
  SN: 'Sachsen',
  ST: 'Sachsen-Anhalt',
  SH: 'Schleswig-Holstein',
  TH: 'Thüringen',
} as const

export type State = keyof typeof STATES

export const isState = (v: unknown): v is State => typeof v === 'string' && v in STATES

const iso = (d: Date) => d.toISOString().slice(0, 10)
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d))
const plus = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000)

/** Ostersonntag (gregorianisch, Algorithmus nach Meeus/Jones/Butcher) */
export function easterSunday(year: number): Date {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return utc(year, month, day)
}

/** Buß- und Bettag: Mittwoch vor dem 23. November */
function repentanceDay(year: number): Date {
  const d = utc(year, 11, 22)
  while (d.getUTCDay() !== 3) d.setUTCDate(d.getUTCDate() - 1)
  return d
}

/** Alle Feiertage eines Jahres für ein Bundesland: "YYYY-MM-DD" → Name */
export function holidaysOfYear(year: number, state: State): Map<string, string> {
  const easter = easterSunday(year)
  const list: [Date, string, State[] | 'alle'][] = [
    [utc(year, 1, 1), 'Neujahr', 'alle'],
    [utc(year, 1, 6), 'Heilige Drei Könige', ['BW', 'BY', 'ST']],
    [utc(year, 3, 8), 'Internationaler Frauentag', year >= 2023 ? ['BE', 'MV'] : ['BE']],
    [plus(easter, -2), 'Karfreitag', 'alle'],
    [plus(easter, 1), 'Ostermontag', 'alle'],
    [utc(year, 5, 1), 'Tag der Arbeit', 'alle'],
    [plus(easter, 39), 'Christi Himmelfahrt', 'alle'],
    [plus(easter, 50), 'Pfingstmontag', 'alle'],
    [plus(easter, 60), 'Fronleichnam', ['BW', 'BY', 'HE', 'NW', 'RP', 'SL']],
    [utc(year, 8, 15), 'Mariä Himmelfahrt', ['SL']],
    [utc(year, 9, 20), 'Weltkindertag', ['TH']],
    [utc(year, 10, 3), 'Tag der Deutschen Einheit', 'alle'],
    [utc(year, 10, 31), 'Reformationstag', ['BB', 'HB', 'HH', 'MV', 'NI', 'SN', 'ST', 'SH', 'TH']],
    [utc(year, 11, 1), 'Allerheiligen', ['BW', 'BY', 'NW', 'RP', 'SL']],
    [repentanceDay(year), 'Buß- und Bettag', ['SN']],
    [utc(year, 12, 25), '1. Weihnachtstag', 'alle'],
    [utc(year, 12, 26), '2. Weihnachtstag', 'alle'],
  ]
  const result = new Map<string, string>()
  for (const [date, name, states] of list) {
    if (states === 'alle' || states.includes(state)) result.set(iso(date), name)
  }
  return result
}

/** Feiertage zwischen zwei Tagen (einschließlich) */
export function holidaysBetween(from: string, to: string, state: State | null): { day: string; name: string }[] {
  if (!state) return []
  const result: { day: string; name: string }[] = []
  for (let year = Number(from.slice(0, 4)); year <= Number(to.slice(0, 4)); year++) {
    for (const [day, name] of holidaysOfYear(year, state)) {
      if (day >= from && day <= to) result.push({ day, name })
    }
  }
  return result.sort((a, b) => a.day.localeCompare(b.day))
}

/** Name des Feiertags an diesem Tag (oder null) */
export function holidayOn(day: string, state: State | null): string | null {
  if (!state) return null
  return holidaysOfYear(Number(day.slice(0, 4)), state).get(day) ?? null
}
