import { sql } from './db.ts'

/** Datensparsamkeit: alte Buchungen nach 30 Tagen löschen, abgelaufene Logins entfernen. */
async function cleanup(): Promise<void> {
  try {
    await sql`delete from sessions      where expires_at < now()`
    await sql`delete from login_codes   where expires_at < now()`
    await sql`delete from desk_bookings where day < current_date - 30`
    await sql`delete from room_bookings where ends_at < now() - interval '30 days'`
    await sql`delete from desk_series   where until < current_date - 30`
    await sql`delete from desk_watches  where day < current_date`
    await sql`delete from desk_releases where day < current_date - 400` // Statistik: gut ein Jahr
  } catch (err) {
    console.error('Aufräumen fehlgeschlagen:', err)
  }
}

export function startCleanup(): void {
  void cleanup()
  setInterval(cleanup, 60 * 60 * 1000).unref() // stündlich
}
