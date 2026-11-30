// Auslastungsstatistik für Admins: nur Zählungen, keine Personen.
// Quelle sind die aktuellen Buchungen (letzte 30 Tage) plus die anonymen Nutzungsdaten älterer Tage.
import { addDaysISO, isoWeekday, isWeekendDay, TIME_ZONE, todayBerlin } from './dates.ts'
import { sql } from './db.ts'
import { holidayOn } from './holidays.ts'
import { getRules } from './rules.ts'

export interface Stats {
  from: string
  to: string
  workdays: number
  deskCount: number
  /** Belegte Platz-Tage / mögliche Platz-Tage */
  occupancy: number | null
  byWeekday: { weekday: number; occupancy: number | null; days: number }[]
  byDesk: { id: string; name: string; booked: number; occupancy: number | null }[]
  byWeek: { week: string; from: string; occupancy: number | null; days: number }[]
  roomHours: number
  releases: number
}

/** ISO-Kalenderwoche als "2026-W49" */
function isoWeekKey(iso: string): string {
  const d = new Date(`${iso}T12:00:00Z`)
  const thursday = new Date(d)
  thursday.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7))
  const jan1 = Date.UTC(thursday.getUTCFullYear(), 0, 1)
  const week = 1 + Math.floor((thursday.getTime() - jan1) / 86_400_000 / 7)
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null)

export async function computeStats(weeks: number): Promise<Stats> {
  const to = todayBerlin()
  const from = addDaysISO(to, -(weeks * 7 - 1))
  const rules = await getRules()

  // Arbeitstage im Zeitraum: Mo–Fr, ohne gesperrte Feiertage
  const workdays: string[] = []
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    if (!isWeekendDay(d) && !holidayOn(d, rules.holidayState)) workdays.push(d)
  }

  const [desks, deskDays, roomMinutes, releases] = await Promise.all([
    sql<{ id: string; name: string }[]>`select id, name from desks order by sort_order, id`,
    sql<{ day: string; desk_id: string }[]>`
      select to_char(day, 'YYYY-MM-DD') as day, desk_id from desk_bookings where day between ${from} and ${to}
      union
      select to_char(day, 'YYYY-MM-DD') as day, desk_id from usage_desk where day between ${from} and ${to}`,
    sql<{ minutes: number }[]>`
      select coalesce(sum(minutes), 0)::int as minutes from (
        select extract(epoch from ends_at - starts_at) / 60 as minutes
        from room_bookings
        where (starts_at at time zone ${TIME_ZONE})::date between ${from} and ${to}
        union all
        select minutes from usage_room where day between ${from} and ${to}
      ) m`,
    sql<{ count: number }[]>`select count(*)::int as count from desk_releases where day between ${from} and ${to}`,
  ])

  const deskIds = new Set(desks.map((d) => d.id))
  const workdaySet = new Set(workdays)
  // Nur noch existierende Plätze an Arbeitstagen zählen
  const used = deskDays.filter((r) => deskIds.has(r.desk_id) && workdaySet.has(r.day))
  const n = desks.length

  const byWeekday = [1, 2, 3, 4, 5].map((weekday) => {
    const days = workdays.filter((d) => isoWeekday(d) === weekday)
    const booked = used.filter((r) => isoWeekday(r.day) === weekday).length
    return { weekday, occupancy: ratio(booked, days.length * n), days: days.length }
  })

  const byDesk = desks.map((d) => {
    const booked = used.filter((r) => r.desk_id === d.id).length
    return { id: d.id, name: d.name, booked, occupancy: ratio(booked, workdays.length) }
  })

  const weekKeys = [...new Set(workdays.map(isoWeekKey))]
  const byWeek = weekKeys.map((week) => {
    const days = workdays.filter((d) => isoWeekKey(d) === week)
    const booked = used.filter((r) => isoWeekKey(r.day) === week).length
    return { week, from: days[0], occupancy: ratio(booked, days.length * n), days: days.length }
  })

  return {
    from,
    to,
    workdays: workdays.length,
    deskCount: n,
    occupancy: ratio(used.length, workdays.length * n),
    byWeekday,
    byDesk,
    byWeek,
    roomHours: Math.round((roomMinutes[0].minutes / 60) * 10) / 10,
    releases: releases[0].count,
  }
}
