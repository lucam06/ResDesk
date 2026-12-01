export interface Member {
  email: string
  display_name: string
  is_admin: boolean
  favorite_desk: string | null
  email_confirmations: boolean
  /** Anmeldung per Passwort möglich */
  has_password: boolean
}

export type ChairSide = 'top' | 'bottom' | 'left' | 'right'

export interface Desk {
  id: string
  name: string
  /** Position im Grundriss (null = nicht platziert) */
  plan_col: number | null
  plan_row: number | null
  chair: ChairSide
  /** Ausstattung, z. B. „2 Monitore“, „Stehtisch“ */
  equipment: string[]
}

export interface Room {
  id: string
  name: string
  plan_col: number | null
  plan_row: number | null
  /** Höhe im Grundriss in Zeilen */
  plan_span: number
}

/** Rastergröße des Grundrisses */
export interface FloorLayout {
  cols: number
  rows: number
}

/** Buchungsregeln (Verwaltung → Regeln) */
export interface BookingRules {
  maxDaysAhead: number | null
  maxRoomMinutes: number | null
  holidayState: string | null
  /** Plätze ohne Check-in werden um checkInUntil freigegeben */
  checkInRequired: boolean
  checkInUntil: string
  /** Letzter buchbarer Tag (aus maxDaysAhead), null = unbegrenzt */
  lastBookableDay: string | null
}

export interface Resources {
  desks: Desk[]
  rooms: Room[]
  layout: FloorLayout
  rules: BookingRules
}

export interface DeskBooking {
  id: number
  desk_id: string
  day: string // YYYY-MM-DD
  user_name: string
  mine: boolean
  /** Eingecheckt (nur relevant, wenn Check-in verlangt wird) */
  checked_in?: boolean
}

export interface RoomBooking {
  id: number
  room_id: string
  starts_at: string // ISO-Zeitstempel
  ends_at: string
  user_name: string
  mine: boolean
}

/** Kurzübersicht eines Tages für die Wochenleiste */
export interface DayOverview {
  day: string // YYYY-MM-DD
  booked: number // belegte Arbeitsplätze
  myDesk: string | null // Name des eigenen Platzes
  myRooms: number // eigene Raumbuchungen
  holiday: string | null // Name des Feiertags (wenn gesperrt)
}

/** Eigene kommende Buchungen ("Meine Buchungen") */
export interface MyBookings {
  desks: { id: number; desk_id: string; desk_name: string; day: string; series_id: number | null }[]
  rooms: { id: number; room_id: string; room_name: string; starts_at: string; ends_at: string }[]
}

/** Eintrag der Wochenübersicht: wer sitzt wann wo */
export interface Presence {
  day: string
  desk_id: string
  desk_name: string
  user_name: string
  mine: boolean
}

/** Regelmäßige Platzbuchung */
export interface DeskSeries {
  id: number
  desk_id: string
  desk_name: string
  weekdays: number[] // 1 = Mo … 5 = Fr
  until: string // YYYY-MM-DD, letzter Tag
  upcoming: number // kommende Termine
}

/** „Benachrichtigen, wenn frei“ (desk_id null = irgendein Platz) */
export interface DeskWatch {
  id: number
  desk_id: string | null
  day?: string
  desk_name?: string | null
}
