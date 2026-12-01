<script setup lang="ts">
// „Dein Tag“: die eigenen Buchungen des gewählten Tages auf einen Blick.
import { computed } from 'vue'
import { timeOf } from '../lib/dates'
import type { Desk, DeskBooking, DeskWatch, Room, RoomBooking } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  desks: Desk[]
  rooms: Room[]
  deskBookings: DeskBooking[]
  roomBookings: RoomBooking[]
  isPast: boolean
  /** Keine neuen Buchungen möglich */
  closed: boolean
  busy: boolean
  favoriteDesk: string | null
  /** Eigene „Benachrichtigen, wenn frei“ für diesen Tag */
  watches: DeskWatch[]
  /** Heute mit Check-in-Pflicht: Frist "HH:MM", sonst null */
  checkIn: string | null
}>()

const emit = defineEmits<{
  'book-desk': [deskId: string]
  unwatch: [deskId: string | null]
  'check-in': [bookingId: number]
  'cancel-desk': [bookingId: number]
  'cancel-room': [bookingId: number]
}>()

const myDesk = computed(() => props.deskBookings.find((b) => b.mine))
const myRooms = computed(() => props.roomBookings.filter((b) => b.mine))

const deskName = (id: string) => props.desks.find((d) => d.id === id)?.name ?? id
const roomName = (id: string) => props.rooms.find((r) => r.id === id)?.name ?? id
/** Lieblingsplatz: frei → Ein-Klick-Buchung, belegt → Hinweis */
const favorite = computed(() => {
  const id = props.favoriteDesk
  if (!id || props.closed || myDesk.value || !props.desks.some((d) => d.id === id)) return null
  const taken = props.deskBookings.some((b) => b.desk_id === id)
  return { id, name: deskName(id), taken }
})

const isOver = (b: RoomBooking) => new Date(b.ends_at).getTime() <= Date.now()
</script>

<template>
  <section class="myday card" aria-labelledby="myday-title">
    <h2 id="myday-title" class="section-title">Dein Tag</h2>

    <ul v-if="myDesk || myRooms.length" class="myday__list">
      <li v-if="myDesk" class="myday__item">
        <span class="myday__icon"><AppIcon name="desk" /></span>
        <span class="myday__text">
          <strong>{{ deskName(myDesk.desk_id) }}</strong>
          <span class="muted">ganztägig</span>
          <span v-if="checkIn && myDesk.checked_in" class="checkin-ok">
            <AppIcon name="check" :size="14" />eingecheckt
          </span>
          <span v-else-if="checkIn" class="checkin-due">Bis {{ checkIn }} Uhr einchecken, sonst wird er freigegeben</span>
        </span>
        <button
          v-if="checkIn && !myDesk.checked_in"
          class="btn btn--primary btn--sm"
          :disabled="busy"
          @click="emit('check-in', myDesk.id)"
        >
          Einchecken
        </button>
        <button
          v-if="!isPast"
          class="btn btn--ghost btn--sm"
          :disabled="busy"
          @click="emit('cancel-desk', myDesk.id)"
        >
          Stornieren
        </button>
      </li>
      <li v-for="b in myRooms" :key="b.id" class="myday__item">
        <span class="myday__icon"><AppIcon name="room" /></span>
        <span class="myday__text">
          <strong>{{ roomName(b.room_id) }}</strong>
          <span class="muted tabular">{{ timeOf(b.starts_at) }}–{{ timeOf(b.ends_at) }}</span>
        </span>
        <button
          v-if="!isOver(b)"
          class="btn btn--ghost btn--sm"
          :disabled="busy"
          @click="emit('cancel-room', b.id)"
        >
          Stornieren
        </button>
      </li>
    </ul>

    <p v-else-if="!favorite" class="muted myday__empty">
      {{
        isPast
          ? 'An diesem Tag hattest du nichts gebucht.'
          : closed
            ? 'Für diesen Tag hast du nichts gebucht.'
            : 'Noch nichts gebucht. Wähle einen freien Platz oder eine Zeit im Raum.'
      }}
    </p>

    <ul v-if="watches.length && !myDesk" class="myday__watches">
      <li v-for="w in watches" :key="w.id">
        <AppIcon name="bell-on" :size="16" />
        <span>
          Du bekommst eine Mail, sobald
          <strong>{{ w.desk_id ? deskName(w.desk_id) : 'ein Platz' }}</strong> frei wird.
        </span>
        <button class="btn btn--ghost btn--sm" @click="emit('unwatch', w.desk_id)">Abbestellen</button>
      </li>
    </ul>

    <div v-if="favorite" class="myday__favorite">
      <AppIcon name="star" />
      <template v-if="!favorite.taken">
        <span>Dein Lieblingsplatz <strong>{{ favorite.name }}</strong> ist frei.</span>
        <button class="btn btn--primary btn--sm" :disabled="busy" @click="emit('book-desk', favorite.id)">
          Mit einem Klick buchen
        </button>
      </template>
      <span v-else class="muted">
        Dein Lieblingsplatz <strong>{{ favorite.name }}</strong> ist heute schon belegt. Wähle einen
        anderen freien Platz.
      </span>
    </div>
  </section>
</template>
