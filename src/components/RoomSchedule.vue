<script setup lang="ts">
// Raumbuchung als Tages-Zeitleiste im Viertelstundenraster.
// Auswahl: mit der Maus ziehen – oder (Touch/Tastatur) erst Start-, dann End-Viertelstunde antippen.
// Tastatur: ↑/↓ wechseln die Viertelstunde, Umschalt+↑/↓ erweitert die Auswahl, Esc hebt sie auf.
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { ROOM_DAY_END, ROOM_DAY_START, SLOT_MINUTES } from '../config'
import { atMinutes, formatDuration, hhmm, timeOf, toISODate, today } from '../lib/dates'
import type { Room, RoomBooking } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  room: Room
  day: string
  bookings: RoomBooking[]
  /** Keine neuen Buchungen (Vergangenheit, Feiertag, zu weit im Voraus) */
  closed: boolean
  /** Längste Buchung am Stück in Minuten (null = unbegrenzt) */
  maxMinutes: number | null
  busy: boolean
}>()

const emit = defineEmits<{
  book: [start: Date, end: Date]
  cancel: [bookingId: number]
}>()

const SLOT_COUNT = (ROOM_DAY_END - ROOM_DAY_START) / SLOT_MINUTES

// Aktuelle Zeit, jede Minute neu (für „vergangen“ und die Jetzt-Linie)
const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => (timer = setInterval(() => (now.value = Date.now()), 60_000)))
onUnmounted(() => clearInterval(timer))

interface Slot {
  index: number
  minutes: number
  booking?: RoomBooking
  past: boolean
}

const slots = computed<Slot[]>(() => {
  const result: Slot[] = []
  for (let i = 0; i < SLOT_COUNT; i++) {
    const minutes = ROOM_DAY_START + i * SLOT_MINUTES
    const start = atMinutes(props.day, minutes).getTime()
    const end = atMinutes(props.day, minutes + SLOT_MINUTES).getTime()
    const booking = props.bookings.find(
      (b) => new Date(b.starts_at).getTime() < end && new Date(b.ends_at).getTime() > start,
    )
    result.push({ index: i, minutes, booking, past: end <= now.value })
  }
  return result
})

const isFree = (s: Slot | undefined) => !!s && !s.booking && !s.past
/** Auswählbar: frei und der Tag ist nicht gesperrt */
const canSelect = (s: Slot | undefined) => !props.closed && isFree(s)
const rangeFree = (from: number, to: number) => slots.value.slice(from, to + 1).every(canSelect)
/** Höchstzahl Viertelstunden pro Buchung */
const maxSlots = computed(() => (props.maxMinutes ? props.maxMinutes / SLOT_MINUTES : Infinity))
const freeMinutes = computed(() => slots.value.filter(isFree).length * SLOT_MINUTES)
const allPast = computed(() => slots.value.every((s) => s.past))
const statusLabel = computed(() => {
  if (allPast.value) return 'vorbei'
  if (props.closed) return 'nicht buchbar'
  if (freeMinutes.value) return `${formatDuration(freeMinutes.value)} frei`
  return 'ausgebucht'
})

/** Zeitstempel → Minuten seit Mitternacht des angezeigten Tages (Ortszeit) */
function minutesOnDay(iso: string): number {
  const d = new Date(iso)
  const date = toISODate(d)
  if (date < props.day) return 0
  if (date > props.day) return 24 * 60
  return d.getHours() * 60 + d.getMinutes()
}

const clampDay = (m: number) => Math.min(ROOM_DAY_END, Math.max(ROOM_DAY_START, m))
const slotPos = (minutes: number) => (minutes - ROOM_DAY_START) / SLOT_MINUTES
const posStyle = (fromMin: number, toMin: number) => ({
  top: `calc(var(--slot-h) * ${slotPos(fromMin)})`,
  height: `calc(var(--slot-h) * ${slotPos(toMin) - slotPos(fromMin)})`,
})

const blocks = computed(() =>
  props.bookings
    .map((b) => {
      const from = clampDay(minutesOnDay(b.starts_at))
      const to = clampDay(minutesOnDay(b.ends_at))
      return {
        booking: b,
        style: posStyle(from, to),
        slots: (to - from) / SLOT_MINUTES,
        visible: to > from,
        cancellable: b.mine && new Date(b.ends_at).getTime() > now.value,
      }
    })
    .filter((x) => x.visible),
)

const hourMarks = computed(() => {
  const marks: number[] = []
  for (let m = Math.ceil(ROOM_DAY_START / 60) * 60; m <= ROOM_DAY_END; m += 60) marks.push(m)
  return marks
})

/** Höhe des vergangenen Bereichs (Minuten ab Tagesbeginn) bzw. Position der Jetzt-Linie */
const nowMinutes = computed(() => {
  const t = today()
  if (props.day < t) return ROOM_DAY_END
  if (props.day > t) return null
  const d = new Date(now.value)
  return d.getHours() * 60 + d.getMinutes()
})
const pastEnd = computed(() => (nowMinutes.value === null ? ROOM_DAY_START : clampDay(nowMinutes.value)))
const showNowLine = computed(
  () => props.day === today() && nowMinutes.value! > ROOM_DAY_START && nowMinutes.value! < ROOM_DAY_END,
)

// ---- Auswahl ----
const selStart = ref<number | null>(null)
const selEnd = ref<number | null>(null)

function clearSelection() {
  selStart.value = null
  selEnd.value = null
}

const selection = computed(() => {
  if (selStart.value === null || selEnd.value === null) return null
  const from = slots.value[selStart.value].minutes
  const to = slots.value[selEnd.value].minutes + SLOT_MINUTES
  return {
    from,
    to,
    label: `${hhmm(from)}–${hhmm(to)}`,
    duration: formatDuration(to - from),
    tooLong: props.maxMinutes !== null && to - from > props.maxMinutes,
  }
})

const isSelected = (s: Slot) =>
  selStart.value !== null && s.index >= selStart.value && s.index <= selEnd.value!

/** Tippen/Enter: erster Klick = Start, zweiter (späterer) Klick = Ende */
function tap(slot: Slot) {
  if (!canSelect(slot)) return
  const start = selStart.value
  if (start !== null && selEnd.value === start && slot.index > start && rangeFree(start, slot.index)) {
    selEnd.value = slot.index
  } else {
    selStart.value = slot.index
    selEnd.value = slot.index
  }
}

function book() {
  if (!selection.value) return
  emit('book', atMinutes(props.day, selection.value.from), atMinutes(props.day, selection.value.to))
}

// ---- Maus: Zeitraum ziehen ----
const track = ref<HTMLElement>()
let dragging = false
let anchor = 0
let lastPointerWasMouse = false

function slotAt(e: PointerEvent): number {
  const rect = track.value!.getBoundingClientRect()
  const i = Math.floor(((e.clientY - rect.top) / rect.height) * SLOT_COUNT)
  return Math.min(SLOT_COUNT - 1, Math.max(0, i))
}

function onPointerDown(e: PointerEvent) {
  lastPointerWasMouse = e.pointerType === 'mouse'
  if (!lastPointerWasMouse || e.button !== 0) return
  if ((e.target as HTMLElement).closest('.booking')) return
  const i = slotAt(e)
  if (!canSelect(slots.value[i])) return
  e.preventDefault()
  focusIndex.value = i
  const start = selStart.value
  if (start !== null && selEnd.value === start && i > start && rangeFree(start, i)) {
    selEnd.value = i // zweiter Klick nach einem einzelnen Start-Klick
    return
  }
  anchor = i
  selStart.value = i
  selEnd.value = i
  dragging = true
  track.value!.setPointerCapture(e.pointerId)
}

function onPointerMove(e: PointerEvent) {
  if (!dragging) return
  const i = slotAt(e)
  let from = anchor
  let to = anchor
  // Nur bis zur nächsten belegten/vergangenen Viertelstunde ausdehnen
  // Nur bis zur nächsten belegten Viertelstunde bzw. bis zur erlaubten Höchstdauer
  while (to < i && canSelect(slots.value[to + 1]) && to - anchor + 1 < maxSlots.value) to++
  while (from > i && canSelect(slots.value[from - 1]) && anchor - from + 1 < maxSlots.value) from--
  selStart.value = from
  selEnd.value = to
}

function onPointerUp() {
  dragging = false
}

function onSlotClick(e: MouseEvent, slot: Slot) {
  // Mausklicks hat schon onPointerDown verarbeitet; hier nur Touch (detail ≥ 1) und Tastatur (detail 0).
  if (e.detail > 0 && lastPointerWasMouse) return
  focusIndex.value = slot.index
  tap(slot)
}

// ---- Tastatur (Roving Tabindex: nur eine Viertelstunde ist per Tab erreichbar) ----
const focusIndex = ref(0)
const slotEls: HTMLButtonElement[] = []

function firstUsefulIndex() {
  const i = slots.value.findIndex(isFree)
  return i >= 0 ? i : 0
}

async function focusSlot(i: number) {
  focusIndex.value = Math.min(SLOT_COUNT - 1, Math.max(0, i))
  await nextTick()
  slotEls[focusIndex.value]?.focus()
}

function onKeydown(e: KeyboardEvent) {
  const i = focusIndex.value
  let target: number | null = null
  if (e.key === 'ArrowDown') target = i + 1
  else if (e.key === 'ArrowUp') target = i - 1
  else if (e.key === 'Home') target = 0
  else if (e.key === 'End') target = SLOT_COUNT - 1
  else if (e.key === 'Escape') return clearSelection()
  if (target === null) return
  e.preventDefault()
  target = Math.min(SLOT_COUNT - 1, Math.max(0, target))

  if (e.shiftKey && selStart.value !== null && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const length = selEnd.value! - selStart.value + 1
    if (length >= maxSlots.value) {
      // Höchstdauer erreicht – nicht weiter ausdehnen
    } else if (e.key === 'ArrowDown' && target === selEnd.value! + 1 && canSelect(slots.value[target])) {
      selEnd.value = target
    } else if (e.key === 'ArrowUp' && target === selStart.value - 1 && canSelect(slots.value[target])) {
      selStart.value = target
    }
  }
  focusSlot(target)
}

function slotLabel(s: Slot) {
  const time = `${hhmm(s.minutes)} bis ${hhmm(s.minutes + SLOT_MINUTES)}`
  if (s.booking) return `${time}, belegt von ${s.booking.mine ? 'dir' : s.booking.user_name}`
  if (s.past) return `${time}, vergangen`
  return `${time}, frei${isSelected(s) ? ', ausgewählt' : ''}`
}

// Nur bei echten Änderungen zurücksetzen (nicht bei jedem Neuladen mit identischen Daten).
watch(
  () => `${props.day}|${props.bookings.map((b) => `${b.id}:${b.starts_at}:${b.ends_at}`).join()}`,
  () => {
    clearSelection()
    focusIndex.value = firstUsefulIndex()
  },
  { immediate: true },
)
</script>

<template>
  <div class="panel__head">
    <h2 class="section-title">
      <AppIcon name="room" />
      {{ room.name }}
    </h2>
    <span class="badge" :class="freeMinutes && !closed ? 'badge--success' : 'badge--neutral'">
      {{ statusLabel }}
    </span>
  </div>

  <ul class="legend">
    <li><span class="legend__swatch legend__swatch--free" />Frei</li>
    <li><span class="legend__swatch legend__swatch--booked" />Belegt</li>
    <li><span class="legend__swatch legend__swatch--mine" />Deine Buchung</li>
    <li><span class="legend__swatch legend__swatch--past" />Vergangen</li>
  </ul>

  <p v-if="freeMinutes && !closed" class="hint">Zeitraum mit der Maus ziehen – oder Start und Ende nacheinander antippen.</p>

  <div class="timeline">
    <div class="timeline__hours" aria-hidden="true">
      <span v-for="m in hourMarks" :key="m" :style="{ top: `calc(var(--slot-h) * ${slotPos(m)})` }">
        {{ hhmm(m) }}
      </span>
    </div>

    <div
      ref="track"
      class="timeline__track"
      role="group"
      :aria-label="`${room.name}: Viertelstunden von ${hhmm(ROOM_DAY_START)} bis ${hhmm(ROOM_DAY_END)}`"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @keydown="onKeydown"
    >
      <div
        v-if="pastEnd > ROOM_DAY_START"
        class="timeline__past"
        :style="posStyle(ROOM_DAY_START, pastEnd)"
      />

      <button
        v-for="slot in slots"
        :key="slot.index"
        :ref="(el) => (slotEls[slot.index] = el as HTMLButtonElement)"
        class="tslot"
        :class="{
          'tslot--hour': slot.minutes % 60 === 0,
          'tslot--free': canSelect(slot),
        }"
        :tabindex="slot.index === focusIndex ? 0 : -1"
        :aria-disabled="!canSelect(slot)"
        :aria-pressed="isSelected(slot)"
        :aria-label="slotLabel(slot)"
        @click="onSlotClick($event, slot)"
      />

      <div v-if="selection" class="timeline__selection" :style="posStyle(selection.from, selection.to)">
        <span>{{ selection.label }}</span>
      </div>

      <div
        v-for="blk in blocks"
        :key="blk.booking.id"
        class="booking"
        :class="{ 'booking--mine': blk.booking.mine, 'booking--short': blk.slots <= 2 }"
        :style="blk.style"
      >
        <span class="booking__text">
          <strong>{{ blk.booking.mine ? 'Du' : blk.booking.user_name }}</strong>
          <span class="tabular">{{ timeOf(blk.booking.starts_at) }}–{{ timeOf(blk.booking.ends_at) }}</span>
        </span>
        <button
          v-if="blk.cancellable"
          class="booking__cancel"
          :disabled="busy"
          :aria-label="`Buchung ${timeOf(blk.booking.starts_at)}–${timeOf(blk.booking.ends_at)} stornieren`"
          title="Stornieren"
          @click="emit('cancel', blk.booking.id)"
        >
          <AppIcon name="x" :size="14" />
        </button>
      </div>

      <div
        v-if="showNowLine"
        class="timeline__now"
        :style="{ top: `calc(var(--slot-h) * ${slotPos(nowMinutes!)})` }"
        aria-hidden="true"
      />
    </div>
  </div>

  <Transition name="slide-up">
    <div v-if="selection" class="selection-bar" role="status">
      <span class="selection-bar__text">
        <AppIcon name="clock" />
        <span>
          <strong class="tabular">{{ selection.label }}</strong>
          <span class="muted"> · {{ selection.duration }}</span>
          <span v-if="selection.tooLong" class="selection-bar__warning">
            Höchstens {{ formatDuration(maxMinutes!) }} am Stück
          </span>
        </span>
      </span>
      <span class="selection-bar__actions">
        <button class="btn btn--icon btn--sm" aria-label="Auswahl aufheben" title="Auswahl aufheben" @click="clearSelection">
          <AppIcon name="x" />
        </button>
        <button class="btn btn--primary btn--sm" :disabled="busy || selection.tooLong" @click="book">
          Buchen
        </button>
      </span>
    </div>
  </Transition>
</template>
