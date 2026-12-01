import postgres from 'postgres'
import { config } from './config.ts'

export const sql = postgres(config.databaseUrl, {
  onnotice: () => {}, // "already exists"-Hinweise bei Migrationen unterdrücken
})

/** Übersetzt Verstöße gegen Datenbankregeln in verständliche Meldungen (HTTP 409). */
export function describeDbError(err: unknown): string | null {
  if (!(err instanceof postgres.PostgresError)) return null
  switch (err.constraint_name) {
    case 'one_desk_per_person_a_day':
      return 'Du hast an diesem Tag schon einen Platz gebucht.'
    case 'desk_already_booked':
      return 'Dieser Platz wurde gerade von jemand anderem gebucht.'
    case 'room_no_overlap':
      return 'Der Zeitraum überschneidet sich mit einer anderen Buchung.'
    case 'room_quarter_hours':
      return 'Raumbuchungen sind nur im Viertelstundenraster möglich.'
    case 'room_valid_range':
      return 'Das Ende muss nach dem Beginn liegen.'
    case 'members_pkey':
      return 'Diese E-Mail-Adresse ist schon eingetragen.'
    case 'desks_pkey':
    case 'rooms_pkey':
      return 'Diese ID gibt es schon.'
  }
  if (err.code === '23503') return 'Platz oder Raum existiert nicht.'
  return null
}
