import { TIME_ZONE } from './dates.ts'
import { sql } from './db.ts'

/**
 * Datensparsamkeit: alte Buchungen nach 30 Tagen löschen, abgelaufene Logins entfernen.
 * Vor dem Löschen werden anonyme Nutzungsdaten (welcher Platz/Raum an welchem Tag, ohne Person)
 * für die Auslastungsstatistik übernommen; auch diese verschwinden nach gut einem Jahr.
 */
export async function cleanup(): Promise<void> {
  try {
    await sql`delete from sessions      where expires_at < now()`
    await sql`delete from login_codes   where expires_at < now()`

    await sql.begin(async (tx) => {
      await tx`
        insert into usage_desk (day, desk_id)
        select day, desk_id from desk_bookings where day < current_date - 30
        on conflict do nothing`
      await tx`
        insert into usage_room (day, room_id, minutes)
        select (starts_at at time zone ${TIME_ZONE})::date, room_id,
               sum(extract(epoch from ends_at - starts_at) / 60)::int
        from room_bookings where ends_at < now() - interval '30 days'
        group by 1, 2
        on conflict (day, room_id) do update set minutes = usage_room.minutes + excluded.minutes`
      await tx`delete from desk_bookings where day < current_date - 30`
      await tx`delete from room_bookings where ends_at < now() - interval '30 days'`
    })

    await sql`delete from desk_series   where until < current_date - 30`
    await sql`delete from desk_watches  where day < current_date`
    await sql`delete from desk_releases where day < current_date - 400` // Statistik: gut ein Jahr
    await sql`delete from usage_desk    where day < current_date - 400`
    await sql`delete from usage_room    where day < current_date - 400`
  } catch (err) {
    console.error('Aufräumen fehlgeschlagen:', err)
  }
}

export function startCleanup(): void {
  void cleanup()
  setInterval(cleanup, 60 * 60 * 1000).unref() // stündlich
}
