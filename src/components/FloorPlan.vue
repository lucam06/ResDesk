<script setup lang="ts">
// Arbeitsplätze als Grundriss. Positionen kommen aus der Datenbank (Admin → Grundriss).
import { computed, ref, watch } from 'vue'
import { timeOf, today } from '../lib/dates'
import { floorBox, rowTemplate, usedRows } from '../lib/floorplan'
import { firstName, initials } from '../lib/text'
import type { Desk, DeskBooking, DeskWatch, FloorLayout, Room, RoomBooking } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  day: string
  desks: Desk[]
  bookings: DeskBooking[]
  rooms: Room[]
  roomBookings: RoomBooking[]
  layout: FloorLayout
  isPast: boolean
  /** Keine neuen Buchungen (Vergangenheit, Feiertag, zu weit im Voraus) */
  closed: boolean
  busy: boolean
  favoriteDesk: string | null
  /** Eigene „Benachrichtigen, wenn frei“ für diesen Tag */
  watches: DeskWatch[]
}>()

const emit = defineEmits<{
  book: [deskId: string]
  cancel: [bookingId: number]
  'open-room': [roomId: string]
  /** Benachrichtigung ein-/ausschalten (null = irgendein Platz) */
  'toggle-watch': [deskId: string | null]
}>()

const bookingByDesk = computed(() => new Map(props.bookings.map((b) => [b.desk_id, b])))
const myBooking = computed(() => props.bookings.find((b) => b.mine))
const freeCount = computed(() => props.desks.filter((d) => !bookingByDesk.value.has(d.id)).length)
const canBook = computed(() => !props.closed && !myBooking.value)
/** Benachrichtigungen sind möglich, solange man an dem Tag buchen dürfte */
const canWatch = canBook
const isWatched = (deskId: string | null) => props.watches.some((w) => w.desk_id === deskId)

// ---- Ausstattung: Anzeige und Filter (Auswahl wird im Browser gemerkt) ----
const FILTER_KEY = 'resdesk_equipment_filter'
const allEquipment = computed(() => [...new Set(props.desks.flatMap((d) => d.equipment))].sort())
const filter = ref<string[]>(JSON.parse(localStorage.getItem(FILTER_KEY) ?? '[]'))
// Filter auf vorhandene Begriffe beschränken (z. B. nach Umbenennen in der Verwaltung)
const activeFilter = computed(() => filter.value.filter((f) => allEquipment.value.includes(f)))
watch(filter, (f) => localStorage.setItem(FILTER_KEY, JSON.stringify(f)), { deep: true })

function toggleFilter(tag: string) {
  filter.value = activeFilter.value.includes(tag)
    ? activeFilter.value.filter((t) => t !== tag)
    : [...activeFilter.value, tag]
}

const matches = (desk: Desk) => activeFilter.value.every((f) => desk.equipment.includes(f))
const matchCount = computed(() => props.desks.filter(matches).length)

/** Kurzform für die Kachel: zwei Begriffe, Rest als „+n“ */
function equipmentShort(desk: Desk) {
  const [a, b, ...rest] = desk.equipment
  return [a, b].filter(Boolean).join(' · ') + (rest.length ? ` +${rest.length}` : '')
}
const equipmentText = (desk: Desk) => (desk.equipment.length ? `, ${desk.equipment.join(', ')}` : '')

/** Plätze mit Position; nicht platzierte kommen in Zeilen unter den Grundriss. */
const seats = computed(() => {
  let extra = 0
  const cols = props.layout.cols
  return props.desks.map((desk) => {
    const placed = desk.plan_col !== null && desk.plan_row !== null
    const col = placed ? desk.plan_col! : (extra % cols) + 1
    const row = placed ? desk.plan_row! : props.layout.rows + 2 + Math.floor(extra++ / cols)
    return { desk, col, row, chair: desk.chair, booking: bookingByDesk.value.get(desk.id) }
  })
})

const placedRooms = computed(() =>
  props.rooms.filter((r) => r.plan_col !== null && r.plan_row !== null),
)

const totalRows = computed(() => Math.max(props.layout.rows, ...seats.value.map((s) => s.row)))
const hasUnplaced = computed(() => props.desks.some((d) => d.plan_col === null || d.plan_row === null))

const gridStyle = computed(() => {
  const used = usedRows([
    ...seats.value,
    ...placedRooms.value.map((r) => ({ col: r.plan_col, row: r.plan_row, span: r.plan_span })),
  ])
  if (hasUnplaced.value) used.add(props.layout.rows + 1) // Zeile für die Zwischenüberschrift
  return {
    gridTemplateColumns: `repeat(${props.layout.cols}, minmax(0, 1fr))`,
    gridTemplateRows: rowTemplate(totalRows.value, used),
    '--plan-cols': props.layout.cols,
  }
})

const floorStyle = computed(() =>
  floorBox(props.desks.map((d) => ({ col: d.plan_col, row: d.plan_row }))),
)

/** Kurzstatus eines Raums für den Grundriss */
function roomStatus(room: Room) {
  const list = props.roomBookings.filter((b) => b.room_id === room.id)
  if (props.day === today()) {
    const now = Date.now()
    const current = list.find(
      (b) => new Date(b.starts_at).getTime() <= now && new Date(b.ends_at).getTime() > now,
    )
    if (current) return `Belegt bis ${timeOf(current.ends_at)}`
  }
  if (props.isPast) return list.length ? `${list.length} Buchung${list.length > 1 ? 'en' : ''}` : 'Keine Buchungen'
  if (props.closed && !list.length) return 'Nicht buchbar'
  if (!list.length) return 'Ganzer Tag frei'
  return `${list.length} Buchung${list.length > 1 ? 'en' : ''}`
}

function seatLabel(desk: Desk, b?: DeskBooking) {
  const state = !b ? 'frei' : b.mine ? 'dein Platz' : `belegt von ${b.user_name}`
  return `${desk.name}, ${state}${equipmentText(desk)}`
}
</script>

<template>
  <div class="panel__head">
    <h2 class="section-title">
      <AppIcon name="desk" />
      Arbeitsplätze
    </h2>
    <span class="badge" :class="freeCount ? 'badge--success' : 'badge--neutral'">
      {{ freeCount }} von {{ desks.length }} frei
    </span>
  </div>

  <ul class="legend">
    <li><span class="legend__swatch legend__swatch--free" />Frei</li>
    <li><span class="legend__swatch legend__swatch--booked" />Belegt</li>
    <li><span class="legend__swatch legend__swatch--mine" />Dein Platz</li>
  </ul>

  <div v-if="!freeCount && !myBooking" class="notice notice--warning notice--action">
    <AppIcon name="info" />
    <span>An diesem Tag sind alle Plätze belegt.</span>
    <button
      v-if="canWatch"
      class="btn btn--secondary btn--sm"
      :aria-pressed="isWatched(null)"
      @click="emit('toggle-watch', null)"
    >
      <AppIcon :name="isWatched(null) ? 'bell-on' : 'bell'" :size="16" />
      {{ isWatched(null) ? 'Du wirst benachrichtigt' : 'Benachrichtigen, wenn einer frei wird' }}
    </button>
  </div>
  <p v-else-if="myBooking && !closed && freeCount" class="hint">
    Pro Tag ist ein Platz möglich. Zum Wechseln erst deinen Platz stornieren.
  </p>
  <p v-else-if="canBook" class="hint">Freien Tisch anklicken, um ihn zu buchen.</p>

  <div v-if="allEquipment.length" class="equip-filter" role="group" aria-label="Nach Ausstattung filtern">
    <span class="equip-filter__label">Ausstattung:</span>
    <button
      v-for="tag in allEquipment"
      :key="tag"
      type="button"
      class="chip-btn"
      :aria-pressed="activeFilter.includes(tag)"
      @click="toggleFilter(tag)"
    >
      {{ tag }}
    </button>
    <span v-if="activeFilter.length" class="equip-filter__result" aria-live="polite">
      {{ matchCount }} {{ matchCount === 1 ? 'passender Platz' : 'passende Plätze' }}
      <button type="button" class="btn btn--ghost btn--sm" @click="filter = []">Zurücksetzen</button>
    </span>
  </div>

  <div class="floorplan-scroll">
  <div class="floorplan" role="list" aria-label="Grundriss" :style="gridStyle">
    <span v-if="floorStyle" class="floorplan__floor" :style="floorStyle" aria-hidden="true" />

    <p
      v-if="hasUnplaced"
      class="floorplan__extra"
      :style="{ gridRow: layout.rows + 1, gridColumn: '1 / -1' }"
    >
      Weitere Plätze (nicht im Grundriss)
    </p>

    <!-- Räume -->
    <button
      v-for="room in placedRooms"
      :key="room.id"
      class="fp-room"
      role="listitem"
      :style="{ gridColumn: room.plan_col!, gridRow: `${room.plan_row} / span ${room.plan_span}` }"
      :aria-label="`${room.name}: ${roomStatus(room)}. Zeitplan öffnen`"
      @click="emit('open-room', room.id)"
    >
      <AppIcon name="room" :size="20" />
      <span class="fp-room__name">{{ room.name }}</span>
      <span class="fp-room__status">{{ roomStatus(room) }}</span>
      <span class="fp-room__cta">Zeitplan <AppIcon name="chevron-right" :size="14" /></span>
    </button>

    <!-- Tische -->
    <div
      v-for="{ desk, col, row, chair, booking } in seats"
      :key="desk.id"
      class="fp-seat"
      :class="[`fp-seat--chair-${chair}`, { 'fp-seat--dim': !matches(desk) }]"
      :style="{ gridRow: row, gridColumn: col }"
      role="listitem"
    >
      <span
        class="fp-chair"
        :class="{ 'fp-chair--free': !booking, 'fp-chair--mine': booking?.mine }"
        aria-hidden="true"
      />

      <!-- Belegter Platz: Glocke für „Benachrichtigen, wenn frei“ -->
      <button
        v-if="booking && !booking.mine && canWatch"
        class="fp-watch"
        :class="{ 'fp-watch--on': isWatched(desk.id) }"
        :aria-pressed="isWatched(desk.id)"
        :aria-label="`${desk.name}: benachrichtigen, wenn frei`"
        :title="isWatched(desk.id) ? 'Du wirst benachrichtigt, wenn der Platz frei wird' : 'Benachrichtigen, wenn frei'"
        @click="emit('toggle-watch', desk.id)"
      >
        <AppIcon :name="isWatched(desk.id) ? 'bell-on' : 'bell'" :size="14" />
      </button>

      <button
        v-if="!booking && canBook"
        class="fp-desk fp-desk--free fp-desk--action"
        :disabled="busy"
        :aria-label="`${desk.name} buchen${equipmentText(desk)}`"
        @click="emit('book', desk.id)"
      >
        <span class="fp-desk__name">
          {{ desk.name }}
          <AppIcon v-if="desk.id === favoriteDesk" name="star" :size="13" class="fp-desk__fav" />
        </span>
        <span class="fp-desk__state fp-desk__state--free">
          <AppIcon name="check" :size="14" />Frei
        </span>
        <span v-if="desk.equipment.length" class="fp-desk__equip" :title="desk.equipment.join(', ')">
          {{ equipmentShort(desk) }}
        </span>
        <span class="fp-desk__cta">Buchen</span>
      </button>

      <div
        v-else
        class="fp-desk"
        :class="booking ? (booking.mine ? 'fp-desk--mine' : 'fp-desk--booked') : 'fp-desk--free fp-desk--idle'"
        :aria-label="seatLabel(desk, booking)"
        :title="booking && !booking.mine ? booking.user_name : undefined"
      >
        <span class="fp-desk__name">
          {{ desk.name }}
          <AppIcon v-if="desk.id === favoriteDesk" name="star" :size="13" class="fp-desk__fav" />
        </span>
        <span v-if="booking" class="fp-desk__state">
          <span class="avatar avatar--sm" :class="{ 'avatar--primary': booking.mine }">
            {{ initials(booking.user_name) }}
          </span>
          <span class="fp-desk__who">{{ booking.mine ? 'Du' : firstName(booking.user_name) }}</span>
        </span>
        <span v-else class="fp-desk__state fp-desk__state--free">
          <AppIcon name="check" :size="14" />Frei
        </span>
        <span v-if="desk.equipment.length" class="fp-desk__equip" :title="desk.equipment.join(', ')">
          {{ equipmentShort(desk) }}
        </span>
        <button
          v-if="booking?.mine && !isPast"
          class="btn btn--secondary btn--sm fp-desk__cancel"
          :disabled="busy"
          @click="emit('cancel', booking.id)"
        >
          Stornieren
        </button>
      </div>
    </div>
  </div>
  </div>
</template>
