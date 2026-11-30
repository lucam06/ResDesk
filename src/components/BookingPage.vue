<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { atMinutes, firstWorkday, formatLong, shiftWorkday, today } from '../lib/dates'
import { describeError } from '../lib/errors'
import type { Desk, DeskBooking, Room, RoomBooking } from '../types'
import DeskGrid from './DeskGrid.vue'
import RoomSchedule from './RoomSchedule.vue'

const props = defineProps<{ session: Session }>()

const day = ref(firstWorkday())
const desks = ref<Desk[]>([])
const rooms = ref<Room[]>([])
const deskBookings = ref<DeskBooking[]>([])
const roomBookings = ref<RoomBooking[]>([])
const loading = ref(false)
const message = ref('')

async function loadMasterData() {
  const [d, r] = await Promise.all([
    supabase.from('desks').select('*').order('sort_order'),
    supabase.from('rooms').select('*').order('name'),
  ])
  if (d.error || r.error) {
    message.value = describeError((d.error ?? r.error)!)
    return
  }
  desks.value = d.data
  rooms.value = r.data
}

async function loadBookings() {
  loading.value = true
  const dayStart = atMinutes(day.value, 0).toISOString()
  const dayEnd = atMinutes(day.value, 24 * 60).toISOString()
  const [d, r] = await Promise.all([
    supabase.from('desk_bookings').select('*').eq('day', day.value),
    supabase
      .from('room_bookings')
      .select('*')
      .lt('starts_at', dayEnd)
      .gt('ends_at', dayStart)
      .order('starts_at'),
  ])
  loading.value = false
  if (d.error || r.error) {
    message.value = describeError((d.error ?? r.error)!)
    return
  }
  deskBookings.value = d.data
  roomBookings.value = r.data
}

async function run(action: PromiseLike<{ error: { code?: string; message: string } | null }>) {
  message.value = ''
  const { error } = await action
  if (error) message.value = describeError(error)
  await loadBookings()
}

const bookDesk = (deskId: string) =>
  run(supabase.from('desk_bookings').insert({ desk_id: deskId, day: day.value }))

const cancelDesk = (id: number) => run(supabase.from('desk_bookings').delete().eq('id', id))

const bookRoom = (roomId: string, start: Date, end: Date) =>
  run(
    supabase.from('room_bookings').insert({
      room_id: roomId,
      starts_at: start.toISOString(),
      ends_at: end.toISOString(),
    }),
  )

const cancelRoom = (id: number) => run(supabase.from('room_bookings').delete().eq('id', id))

// Beim Zurückkehren in den Tab neu laden, damit die Ansicht aktuell bleibt.
function onVisible() {
  if (document.visibilityState === 'visible') loadBookings()
}

watch(day, () => {
  if (!day.value) {
    day.value = firstWorkday() // Datumsfeld wurde geleert
    return
  }
  message.value = ''
  loadBookings()
})

onMounted(async () => {
  document.addEventListener('visibilitychange', onVisible)
  await loadMasterData()
  await loadBookings()
})

onUnmounted(() => document.removeEventListener('visibilitychange', onVisible))

const logout = () => supabase.auth.signOut()
</script>

<template>
  <header class="toolbar">
    <span class="muted">{{ props.session.user.email }}</span>
    <button class="link" @click="logout">Abmelden</button>
  </header>

  <nav class="day-nav card">
    <button aria-label="Vorheriger Werktag" @click="day = shiftWorkday(day, -1)">‹</button>
    <div class="day-nav__center">
      <strong>{{ formatLong(day) }}</strong>
      <input v-model="day" type="date" :min="today()" aria-label="Datum wählen" />
    </div>
    <button aria-label="Nächster Werktag" @click="day = shiftWorkday(day, 1)">›</button>
  </nav>

  <p v-if="message" class="error" role="alert">{{ message }}</p>

  <section :class="{ loading }">
    <h2>Arbeitsplätze</h2>
    <DeskGrid
      :desks="desks"
      :bookings="deskBookings"
      :user-id="props.session.user.id"
      :is-past="day < today()"
      @book="bookDesk"
      @cancel="cancelDesk"
    />

    <RoomSchedule
      v-for="room in rooms"
      :key="room.id"
      :room="room"
      :day="day"
      :bookings="roomBookings.filter((b) => b.room_id === room.id)"
      :user-id="props.session.user.id"
      @book="(start, end) => bookRoom(room.id, start, end)"
      @cancel="cancelRoom"
    />
  </section>
</template>
