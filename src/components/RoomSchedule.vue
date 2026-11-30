<script setup lang="ts">
// Raumbuchung im Viertelstundenraster:
// 1. Klick auf freien Slot = Start, 2. Klick auf späteren Slot = Ende, dann "Buchen".
import { computed, ref, watch } from 'vue'
import { ROOM_DAY_END, ROOM_DAY_START, SLOT_MINUTES } from '../config'
import { atMinutes, hhmm, timeOf } from '../lib/dates'
import type { Room, RoomBooking } from '../types'

const props = defineProps<{
  room: Room
  day: string
  bookings: RoomBooking[]
  userId: string
}>()

const emit = defineEmits<{
  book: [start: Date, end: Date]
  cancel: [bookingId: number]
}>()

interface Slot {
  index: number
  minutes: number
  booking?: RoomBooking
  past: boolean
}

const slots = computed<Slot[]>(() => {
  const now = Date.now()
  const result: Slot[] = []
  for (let m = ROOM_DAY_START, i = 0; m < ROOM_DAY_END; m += SLOT_MINUTES, i++) {
    const start = atMinutes(props.day, m).getTime()
    const end = atMinutes(props.day, m + SLOT_MINUTES).getTime()
    const booking = props.bookings.find(
      (b) => new Date(b.starts_at).getTime() < end && new Date(b.ends_at).getTime() > start,
    )
    result.push({ index: i, minutes: m, booking, past: end <= now })
  }
  return result
})

/** Slots nach Stunde gruppiert (eine Zeile pro Stunde) */
const hours = computed(() => {
  const perHour = 60 / SLOT_MINUTES
  const rows: Slot[][] = []
  for (let i = 0; i < slots.value.length; i += perHour) rows.push(slots.value.slice(i, i + perHour))
  return rows
})

const selStart = ref<number | null>(null)
const selEnd = ref<number | null>(null)

function clearSelection() {
  selStart.value = null
  selEnd.value = null
}

watch(() => [props.day, props.bookings], clearSelection)

const isFree = (s: Slot) => !s.booking && !s.past

function rangeFree(from: number, to: number) {
  return slots.value.slice(from, to + 1).every(isFree)
}

function select(slot: Slot) {
  if (!isFree(slot)) return
  const start = selStart.value
  if (start !== null && selEnd.value === start && slot.index > start && rangeFree(start, slot.index)) {
    selEnd.value = slot.index
  } else {
    selStart.value = slot.index
    selEnd.value = slot.index
  }
}

const isSelected = (s: Slot) =>
  selStart.value !== null && s.index >= selStart.value && s.index <= selEnd.value!

const selectionLabel = computed(() => {
  if (selStart.value === null) return ''
  const from = slots.value[selStart.value].minutes
  const to = slots.value[selEnd.value!].minutes + SLOT_MINUTES
  return `${hhmm(from)}–${hhmm(to)}`
})

function book() {
  if (selStart.value === null) return
  const from = slots.value[selStart.value].minutes
  const to = slots.value[selEnd.value!].minutes + SLOT_MINUTES
  emit('book', atMinutes(props.day, from), atMinutes(props.day, to))
}
</script>

<template>
  <h2>{{ room.name }}</h2>
  <div class="card room">
    <p class="muted">Ersten freien Slot anklicken (Start), dann einen späteren Slot (Ende).</p>

    <div class="room__grid" role="grid">
      <div v-for="row in hours" :key="row[0].minutes" class="room__row" role="row">
        <span class="room__hour">{{ hhmm(row[0].minutes) }}</span>
        <button
          v-for="slot in row"
          :key="slot.index"
          class="slot"
          :class="{
            'slot--booked': slot.booking,
            'slot--mine': slot.booking?.user_id === userId,
            'slot--past': slot.past && !slot.booking,
            'slot--selected': isSelected(slot),
          }"
          :disabled="!isFree(slot)"
          :title="slot.booking ? `${slot.booking.user_name} (${timeOf(slot.booking.starts_at)}–${timeOf(slot.booking.ends_at)})` : hhmm(slot.minutes)"
          role="gridcell"
          @click="select(slot)"
        />
      </div>
    </div>

    <div v-if="selStart !== null" class="room__action">
      <button @click="book">{{ selectionLabel }} buchen</button>
      <button class="link" @click="clearSelection">Auswahl aufheben</button>
    </div>

    <ul v-if="bookings.length" class="room__list">
      <li v-for="b in bookings" :key="b.id">
        <span>{{ timeOf(b.starts_at) }}–{{ timeOf(b.ends_at) }}</span>
        <span>{{ b.user_name }}</span>
        <button
          v-if="b.user_id === userId && new Date(b.ends_at).getTime() > Date.now()"
          class="secondary"
          @click="emit('cancel', b.id)"
        >
          Stornieren
        </button>
      </li>
    </ul>
    <p v-else class="muted">Noch keine Buchungen an diesem Tag.</p>
  </div>
</template>
