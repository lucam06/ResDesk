export interface Desk {
  id: string
  name: string
  sort_order: number
}

export interface Room {
  id: string
  name: string
}

export interface DeskBooking {
  id: number
  desk_id: string
  day: string // YYYY-MM-DD
  user_id: string
  user_name: string
}

export interface RoomBooking {
  id: number
  room_id: string
  starts_at: string // ISO-Zeitstempel
  ends_at: string
  user_id: string
  user_name: string
}
