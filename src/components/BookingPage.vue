<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { api, handleApiError } from '../lib/api'
import {
  firstWorkday,
  formatLong,
  hhmm,
  isWeekend,
  shiftWorkday,
  timeOf,
  today,
  workweek,
} from '../lib/dates'
import { useLiveChanges } from '../lib/live'
import { selectedDay } from '../lib/state'
import { showToast } from '../lib/toast'
import type {
  BookingRules,
  DayOverview,
  Desk,
  DeskBooking,
  DeskWatch,
  FloorLayout,
  Member,
  Resources,
  Room,
  RoomBooking,
} from '../types'
import AppIcon from './AppIcon.vue'
import DayPicker from './DayPicker.vue'
import FloorPlan from './FloorPlan.vue'
import MyDay from './MyDay.vue'
import RoomSchedule from './RoomSchedule.vue'

const props = defineProps<{ member: Member }>()

const day = selectedDay
const desks = ref<Desk[]>([])
const rooms = ref<Room[]>([])
const layout = ref<FloorLayout>({ cols: 3, rows: 5 })
const deskBookings = ref<DeskBooking[]>([])
const roomBookings = ref<RoomBooking[]>([])
const overview = ref<DayOverview[]>([])
const rules = ref<BookingRules>({
  maxDaysAhead: null,
  maxRoomMinutes: null,
  holidayState: null,
  checkInRequired: false,
  checkInUntil: '10:00',
  lastBookableDay: null,
})
const holiday = ref<string | null>(null) // Feiertag am gewählten Tag
const watches = ref<DeskWatch[]>([]) // eigene „Benachrichtigen, wenn frei“ für den Tag
const loaded = ref(false) // erste Daten sind da
const loading = ref(false) // Tageswechsel läuft
const busy = ref(false) // Buchen/Stornieren läuft
const tab = ref('desks') // nur auf schmalen Bildschirmen sichtbar

const isPast = computed(() => day.value < today())
const weekend = computed(() => isWeekend(day.value))
/** Weiter in der Zukunft, als die Regeln erlauben */
const tooFar = computed(() => !!rules.value.lastBookableDay && day.value > rules.value.lastBookableDay)
/** Neue Buchungen nicht möglich (Bestehende lassen sich – außer in der Vergangenheit – stornieren) */
const closed = computed(() => isPast.value || tooFar.value || !!holiday.value)
const bookingsByRoom = computed(() => {
  const map = new Map<string, RoomBooking[]>(rooms.value.map((r) => [r.id, []]))
  for (const b of roomBookings.value) map.get(b.room_id)?.push(b)
  return map
})
const tabs = computed(() => [
  { id: 'desks', label: 'Arbeitsplätze', icon: 'desk' as const },
  ...rooms.value.map((r) => ({ id: r.id, label: r.name, icon: 'room' as const })),
])

/** Führt eine API-Aktion aus; Fehler werden einheitlich behandelt (siehe handleApiError). */
async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
  try {
    return await action()
  } catch (err) {
    handleApiError(err)
    return undefined
  }
}

async function loadResources() {
  const res = await run(() => api<Resources>('GET', '/resources'))
  if (!res) return
  desks.value = res.desks
  rooms.value = res.rooms
  layout.value = res.layout
  rules.value = res.rules
}

// Laufende Nummer: Antworten für einen inzwischen verlassenen Tag werden verworfen.
let bookingsRequest = 0
/** @param quiet ohne Ladeanzeige (Hintergrund-Aktualisierung durch Live-Änderungen) */
async function loadBookings(quiet = false) {
  const no = ++bookingsRequest
  const d = day.value
  if (!quiet) loading.value = true
  const res = await run(() =>
    api<{ desks: DeskBooking[]; rooms: RoomBooking[]; holiday: string | null; watches: DeskWatch[] }>(
      'GET',
      `/bookings?day=${d}`,
    ),
  )
  if (no !== bookingsRequest) return
  loading.value = false
  loaded.value = true
  if (!res) return
  deskBookings.value = res.desks
  roomBookings.value = res.rooms
  holiday.value = res.holiday
  watches.value = res.watches
}

interface OverviewResponse {
  desks: { day: string; booked: number; my_desk: string | null }[]
  rooms: { day: string; mine: number }[]
  holidays: { day: string; name: string }[]
}

let overviewRequest = 0
async function loadOverview() {
  const no = ++overviewRequest
  const week = workweek(day.value)
  const res = await run(() =>
    api<OverviewResponse>('GET', `/overview?from=${week[0]}&to=${week[4]}`),
  )
  if (!res || no !== overviewRequest) return
  overview.value = week.map((d) => {
    const desk = res.desks.find((x) => x.day === d)
    return {
      day: d,
      booked: desk?.booked ?? 0,
      myDesk: desk?.my_desk ?? null,
      myRooms: res.rooms.find((x) => x.day === d)?.mine ?? 0,
      holiday: res.holidays.find((x) => x.day === d)?.name ?? null,
    }
  })
}

const reload = () => Promise.all([loadBookings(), loadOverview()])

/** Buchen/Stornieren mit Erfolgsmeldung; optional mit „Rückgängig“. */
async function change(action: () => Promise<unknown>, success: string, undo?: () => Promise<unknown>) {
  if (busy.value) return
  busy.value = true
  const ok = await run(async () => {
    await action()
    return true
  })
  busy.value = false
  if (ok) {
    showToast(
      success,
      'success',
      undo && { label: 'Rückgängig', run: () => change(undo, 'Buchung wiederhergestellt') },
    )
  }
  await reload()
}

async function checkIn(bookingId: number) {
  const ok = await run(() => api('POST', `/desk-bookings/${bookingId}/check-in`))
  if (!ok) return
  showToast('Eingecheckt – dein Platz bleibt reserviert')
  await loadBookings(true)
}

/** „Benachrichtigen, wenn frei“ ein-/ausschalten (deskId null = irgendein Platz) */
async function toggleWatch(deskId: string | null) {
  const existing = watches.value.find((w) => w.desk_id === deskId)
  const what = deskId ? deskName(deskId) : 'ein Platz'
  const ok = existing
    ? await run(() => api('DELETE', `/desk-watches/${existing.id}`))
    : await run(() => api('POST', '/desk-watches', { day: day.value, deskId }))
  if (!ok) return
  showToast(existing ? 'Benachrichtigung abbestellt' : `Du bekommst eine Mail, sobald ${what} frei wird`)
  await loadBookings(true)
}

const deskName = (id: string) => desks.value.find((d) => d.id === id)?.name ?? id
const roomName = (id: string) => rooms.value.find((r) => r.id === id)?.name ?? id

const postDesk = (deskId: string, d: string) => api('POST', '/desk-bookings', { deskId, day: d })
const postRoom = (roomId: string, startsAt: string, endsAt: string) =>
  api('POST', '/room-bookings', { roomId, startsAt, endsAt })

function bookDesk(deskId: string) {
  change(() => postDesk(deskId, day.value), `${deskName(deskId)} gebucht`)
}

function cancelDesk(id: number) {
  const b = deskBookings.value.find((x) => x.id === id)
  if (!b) return
  change(
    () => api('DELETE', `/desk-bookings/${id}`),
    `${deskName(b.desk_id)} storniert`,
    () => postDesk(b.desk_id, b.day),
  )
}

function bookRoom(room: Room, start: Date, end: Date) {
  const label = `${hhmm(start.getHours() * 60 + start.getMinutes())}–${hhmm(end.getHours() * 60 + end.getMinutes())}`
  change(
    () => postRoom(room.id, start.toISOString(), end.toISOString()),
    `${room.name} ${label} gebucht`,
  )
}

function cancelRoom(id: number) {
  const b = roomBookings.value.find((x) => x.id === id)
  if (!b) return
  change(
    () => api('DELETE', `/room-bookings/${id}`),
    `${roomName(b.room_id)} ${timeOf(b.starts_at)}–${timeOf(b.ends_at)} storniert`,
    () => postRoom(b.room_id, b.starts_at, b.ends_at),
  )
}

/** Klick auf den Raum im Grundriss: Reiter wechseln und zum Zeitplan springen */
async function openRoom(roomId: string) {
  tab.value = roomId
  await nextTick()
  const panel = document.getElementById(`panel-${roomId}`)
  panel?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  panel?.focus({ preventScroll: true })
}

// Änderungen anderer sofort übernehmen – nur nachladen, was den angezeigten Tag/die Woche betrifft.
useLiveChanges(async ({ kinds, days, resync }) => {
  if (resync || kinds.has('resources')) {
    await loadResources()
    await Promise.all([loadBookings(true), loadOverview()])
    return
  }
  const week = workweek(day.value)
  if (days.has(day.value)) loadBookings(true)
  if ([...days].some((d) => week.includes(d))) loadOverview()
})

// Beim Zurückkehren in den Tab neu laden, damit die Ansicht aktuell bleibt.
function onVisible() {
  if (document.visibilityState === 'visible') reload()
}

watch(day, (next, prev) => {
  if (!next) {
    day.value = firstWorkday()
    return
  }
  loadBookings()
  if (workweek(next)[0] !== workweek(prev)[0]) loadOverview()
})

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  await loadResources()
  await reload()
})

onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))
</script>

<template>
  <div class="progress" :class="{ 'progress--active': loading && loaded }" aria-hidden="true" />

  <DayPicker
    v-model="day"
    :overview="overview"
    :desk-count="desks.length"
    :last-bookable-day="rules.lastBookableDay"
  />

  <!-- Erste Ladephase: Platzhalter in der späteren Form, damit nichts springt -->
  <div v-if="!loaded" class="board" aria-busy="true" aria-label="Wird geladen">
    <div class="board__col">
      <div class="skeleton skeleton--card" />
      <div class="skeleton skeleton--plan" />
    </div>
    <div class="board__col">
      <div class="skeleton skeleton--timeline" />
    </div>
  </div>

  <section v-else-if="weekend" class="card empty-state">
    <span class="empty-state__icon"><AppIcon name="sun" :size="28" /></span>
    <h2>Wochenende</h2>
    <p class="muted">Am Wochenende gibt es nichts zu buchen.</p>
    <button class="btn btn--primary" @click="day = shiftWorkday(day, 1)">Zum nächsten Werktag</button>
  </section>

  <template v-else>
    <p v-if="isPast" class="notice notice--warning">
      <AppIcon name="clock" />
      Dieser Tag liegt in der Vergangenheit, du kannst ihn nur ansehen.
    </p>
    <p v-else-if="holiday" class="notice notice--warning">
      <AppIcon name="sun" />
      {{ holiday }} ist ein Feiertag – an diesem Tag kann nicht gebucht werden.
    </p>
    <p v-else-if="tooFar" class="notice notice--info">
      <AppIcon name="calendar" />
      Für diesen Tag kann noch nicht gebucht werden: höchstens {{ rules.maxDaysAhead }} Tage im
      Voraus (bis {{ formatLong(rules.lastBookableDay!) }}).
    </p>

    <div class="board" :class="{ 'board--loading': loading }" :aria-busy="loading">
      <div class="board__col">
        <MyDay
          :desks="desks"
          :rooms="rooms"
          :desk-bookings="deskBookings"
          :room-bookings="roomBookings"
          :is-past="isPast"
          :closed="closed"
          :busy="busy"
          :favorite-desk="props.member.favorite_desk"
          :watches="watches"
          :check-in="day === today() && rules.checkInRequired ? rules.checkInUntil : null"
          @check-in="checkIn"
          @unwatch="toggleWatch"
          @book-desk="bookDesk"
          @cancel-desk="cancelDesk"
          @cancel-room="cancelRoom"
        />

        <div class="tabs" role="tablist" aria-label="Bereich">
          <button
            v-for="t in tabs"
            :id="`tab-${t.id}`"
            :key="t.id"
            class="tabs__tab"
            role="tab"
            :aria-selected="tab === t.id"
            :aria-controls="`panel-${t.id}`"
            @click="tab = t.id"
          >
            <AppIcon :name="t.icon" />
            {{ t.label }}
          </button>
        </div>

        <section
          id="panel-desks"
          class="card panel"
          :class="{ 'panel--active': tab === 'desks' }"
          role="tabpanel"
          aria-labelledby="tab-desks"
        >
          <FloorPlan
            :day="day"
            :desks="desks"
            :bookings="deskBookings"
            :rooms="rooms"
            :room-bookings="roomBookings"
            :layout="layout"
            :is-past="isPast"
            :closed="closed"
            :busy="busy"
            :favorite-desk="props.member.favorite_desk"
            :watches="watches"
            @toggle-watch="toggleWatch"
            @book="bookDesk"
            @cancel="cancelDesk"
            @open-room="openRoom"
          />
        </section>
      </div>

      <div class="board__col">
        <section
          v-for="room in rooms"
          :id="`panel-${room.id}`"
          :key="room.id"
          class="card panel"
          tabindex="-1"
          :class="{ 'panel--active': tab === room.id }"
          role="tabpanel"
          :aria-labelledby="`tab-${room.id}`"
        >
          <RoomSchedule
            :room="room"
            :day="day"
            :bookings="bookingsByRoom.get(room.id) ?? []"
            :closed="closed"
            :max-minutes="rules.maxRoomMinutes"
            :busy="busy"
            @book="(start, end) => bookRoom(room, start, end)"
            @cancel="cancelRoom"
          />
        </section>
      </div>
    </div>
  </template>
</template>
