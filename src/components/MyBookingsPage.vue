<script setup lang="ts">
// Alle kommenden eigenen Buchungen + Platz regelmäßig buchen (Serie)
import { computed, onMounted, ref } from 'vue'
import { tryApi } from '../lib/api'
import { formatMedium, relativeDay, timeOf, toISODate } from '../lib/dates'
import { useLiveChanges } from '../lib/live'
import { navigate } from '../lib/router'
import { selectedDay } from '../lib/state'
import { showToast } from '../lib/toast'
import type { Desk, DeskWatch, Member, MyBookings, Resources } from '../types'
import AppIcon from './AppIcon.vue'
import SeriesPanel from './SeriesPanel.vue'

defineProps<{ member: Member }>()

const data = ref<MyBookings | null>(null)
const desks = ref<Desk[]>([])
const busy = ref(false)
const lastBookableDay = ref<string | null>(null)
const watches = ref<DeskWatch[]>([])

async function unwatch(w: DeskWatch) {
  if (await tryApi('DELETE', `/desk-watches/${w.id}`)) showToast('Benachrichtigung abbestellt')
  load()
}
const seriesPanel = ref<InstanceType<typeof SeriesPanel>>()

interface Item {
  key: string
  kind: 'desk' | 'room'
  id: number
  title: string
  detail: string
  series: boolean
  ics: string
  undo: () => Promise<unknown>
}

/** Buchungen nach Tag gruppiert */
const groups = computed(() => {
  const byDay = new Map<string, Item[]>()
  const add = (day: string, item: Item) => byDay.set(day, [...(byDay.get(day) ?? []), item])
  for (const b of data.value?.desks ?? []) {
    add(b.day, {
      key: `d${b.id}`,
      kind: 'desk',
      id: b.id,
      title: b.desk_name,
      detail: 'ganztägig',
      series: b.series_id !== null,
      ics: `/api/desk-bookings/${b.id}/ics`,
      undo: () => tryApi('POST', '/desk-bookings', { deskId: b.desk_id, day: b.day }),
    })
  }
  for (const b of data.value?.rooms ?? []) {
    add(toISODate(new Date(b.starts_at)), {
      key: `r${b.id}`,
      kind: 'room',
      id: b.id,
      title: b.room_name,
      series: false,
      detail: `${timeOf(b.starts_at)}–${timeOf(b.ends_at)}`,
      ics: `/api/room-bookings/${b.id}/ics`,
      undo: () =>
        tryApi('POST', '/room-bookings', {
          roomId: b.room_id,
          startsAt: b.starts_at,
          endsAt: b.ends_at,
        }),
    })
  }
  return [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b))
})

const count = computed(() => (data.value ? data.value.desks.length + data.value.rooms.length : 0))

async function load() {
  const [mine, res, watchList] = await Promise.all([
    tryApi<MyBookings>('GET', '/my-bookings'),
    tryApi<Resources>('GET', '/resources'),
    tryApi<DeskWatch[]>('GET', '/desk-watches'),
  ])
  if (mine) data.value = mine
  if (watchList) watches.value = watchList
  if (res) {
    desks.value = res.desks
    lastBookableDay.value = res.rules.lastBookableDay
  }
}

async function cancel(item: Item) {
  if (busy.value) return
  busy.value = true
  const path = item.kind === 'desk' ? `/desk-bookings/${item.id}` : `/room-bookings/${item.id}`
  const ok = await tryApi('DELETE', path)
  busy.value = false
  if (ok) {
    showToast(`${item.title} storniert`, 'success', {
      label: 'Rückgängig',
      run: async () => {
        if (await item.undo()) showToast('Buchung wiederhergestellt')
        load()
      },
    })
  }
  load()
  seriesPanel.value?.load() // Zähler der Serie aktualisieren
}

function openDay(day: string) {
  selectedDay.value = day
  navigate('buchen')
}

// Nur Verwaltungsänderungen (z. B. gelöschter Platz) betreffen die eigenen Buchungen von außen
useLiveChanges(({ kinds, resync }) => {
  if (resync || kinds.has('resources')) load()
})

onMounted(load)
</script>

<template>
  <div class="page-head">
    <div>
      <h1>Meine Buchungen</h1>
      <p class="muted">Alle kommenden Plätze und Raumzeiten auf einen Blick.</p>
    </div>
    <a v-if="count" class="btn btn--secondary" href="/api/my-bookings.ics" download>
      <AppIcon name="download" :size="16" />
      Alle in den Kalender
    </a>
  </div>

  <div class="page-grid">
    <section aria-label="Kommende Buchungen" class="stack">
      <template v-if="!data">
        <div v-for="i in 3" :key="i" class="skeleton skeleton--card" />
      </template>

      <div v-else-if="!count" class="card empty-state">
        <span class="empty-state__icon empty-state__icon--primary"><AppIcon name="calendar" :size="28" /></span>
        <h2>Keine kommenden Buchungen</h2>
        <p class="muted">Buche einen Platz oder eine Zeit im Raum, dann erscheint sie hier.</p>
        <a class="btn btn--primary" href="#/">Jetzt buchen</a>
      </div>

      <article v-for="[day, items] in groups" :key="day" class="card daygroup">
        <header class="daygroup__head">
          <h2>
            {{ formatMedium(day) }}
            <span v-if="relativeDay(day)" class="chip">{{ relativeDay(day) }}</span>
          </h2>
          <button class="btn btn--ghost btn--sm" @click="openDay(day)">
            Tag ansehen <AppIcon name="chevron-right" :size="14" />
          </button>
        </header>
        <ul class="myday__list">
          <li v-for="item in items" :key="item.key" class="myday__item">
            <span class="myday__icon"><AppIcon :name="item.kind === 'desk' ? 'desk' : 'room'" /></span>
            <span class="myday__text">
              <strong>{{ item.title }}</strong>
              <span class="muted tabular">{{ item.detail }}</span>
              <span v-if="item.series" class="chip chip--neutral" title="Teil einer regelmäßigen Buchung">
                <AppIcon name="repeat" :size="12" />Serie
              </span>
            </span>
            <a
              class="btn btn--icon btn--sm"
              :href="item.ics"
              download
              :aria-label="`${item.title} in den Kalender übernehmen`"
              title="In den Kalender (.ics)"
            >
              <AppIcon name="download" :size="16" />
            </a>
            <button class="btn btn--ghost btn--sm" :disabled="busy" @click="cancel(item)">
              Stornieren
            </button>
          </li>
        </ul>
      </article>
    </section>

    <div class="stack">
      <section v-if="watches.length" class="card stack" aria-labelledby="watch-title">
        <h2 id="watch-title" class="section-title"><AppIcon name="bell" />Benachrichtigungen</h2>
        <p class="hint">Du bekommst eine Mail, sobald einer dieser Plätze frei wird.</p>
        <ul class="watch-list">
          <li v-for="w in watches" :key="w.id">
            <span>
              <strong>{{ w.desk_name ?? 'Irgendein Platz' }}</strong>
              <span class="muted"> · {{ formatMedium(w.day!) }}</span>
            </span>
            <button class="btn btn--ghost btn--sm" @click="unwatch(w)">Abbestellen</button>
          </li>
        </ul>
      </section>

      <SeriesPanel
        ref="seriesPanel"
        :member="member"
        :desks="desks"
        :last-bookable-day="lastBookableDay"
        @changed="load"
      />
    </div>
  </div>
</template>
