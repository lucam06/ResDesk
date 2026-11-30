<script setup lang="ts">
import { computed } from 'vue'
import type { Desk, DeskBooking } from '../types'

const props = defineProps<{
  desks: Desk[]
  bookings: DeskBooking[]
  userId: string
  isPast: boolean
}>()

const emit = defineEmits<{
  book: [deskId: string]
  cancel: [bookingId: number]
}>()

const bookingByDesk = computed(() => new Map(props.bookings.map((b) => [b.desk_id, b])))
const myBooking = computed(() => props.bookings.find((b) => b.user_id === props.userId))
</script>

<template>
  <p v-if="myBooking" class="muted">
    Du sitzt an diesem Tag auf
    <strong>{{ desks.find((d) => d.id === myBooking!.desk_id)?.name }}</strong>.
  </p>

  <ul class="desk-grid">
    <li
      v-for="desk in desks"
      :key="desk.id"
      class="desk"
      :class="{
        'desk--free': !bookingByDesk.get(desk.id),
        'desk--mine': bookingByDesk.get(desk.id)?.user_id === userId,
      }"
    >
      <span class="desk__name">{{ desk.name }}</span>

      <template v-if="bookingByDesk.get(desk.id)">
        <span class="desk__who">{{ bookingByDesk.get(desk.id)!.user_name }}</span>
        <button
          v-if="bookingByDesk.get(desk.id)!.user_id === userId && !isPast"
          class="secondary"
          @click="emit('cancel', bookingByDesk.get(desk.id)!.id)"
        >
          Stornieren
        </button>
      </template>

      <template v-else>
        <span class="desk__who muted">frei</span>
        <button v-if="!isPast && !myBooking" @click="emit('book', desk.id)">Buchen</button>
      </template>
    </li>
  </ul>
</template>
