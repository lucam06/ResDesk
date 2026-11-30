interface DbError {
  code?: string
  message: string
}

/** Übersetzt Datenbankfehler in verständliche Meldungen. */
export function describeError(error: DbError): string {
  const msg = error.message ?? ''
  if (msg.includes('one_desk_per_person_a_day')) {
    return 'Du hast an diesem Tag schon einen Platz gebucht.'
  }
  if (msg.includes('desk_already_booked')) {
    return 'Dieser Platz wurde gerade von jemand anderem gebucht.'
  }
  if (msg.includes('room_no_overlap') || error.code === '23P01') {
    return 'Der Zeitraum überschneidet sich mit einer anderen Buchung.'
  }
  if (error.code === '42501') {
    return 'Keine Berechtigung: Vergangene Zeiträume sind nicht buchbar, oder du bist nicht als Mitglied eingetragen.'
  }
  return `Unerwarteter Fehler: ${msg}`
}
