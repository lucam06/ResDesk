<script setup lang="ts">
// Wochenübersicht: Wer ist wann im Büro (und an welchem Platz)?
import { computed, onMounted, ref, watch } from 'vue'
import { tryApi } from '../lib/api'
import {
  addDays,
  dayMonth,
  firstWorkday,
  formatLong,
  isoWeek,
  monthLabel,
  today,
  weekdayShort,
  workweek,
} from '../lib/dates'
import { useLiveChanges } from '../lib/live'
import { navigate } from '../lib/router'
import { selectedDay } from '../lib/state'
import { firstName, initials } from '../lib/text'
import type { Desk, Presence } from '../types'
import AppIcon from './AppIcon.vue'

const monday = ref(workweek(selectedDay.value)[0])
const days = computed(() => workweek(monday.value))
const entries = ref<Presence[] | null>(null)
const deskCount = ref(0)
const todayIso = today()

let request = 0
async function load() {
  const no = ++request
  const res = await tryApi<Presence[]>(
    'GET',
    `/presence?from=${days.value[0]}&to=${days.value[4]}`,
  )
  if (res && no === request) entries.value = res
}

/** Zeilen: eine Person pro Zeile, du zuerst */
const rows = computed(() => {
  const people = new Map<string, { name: string; mine: boolean; cells: Map<string, Presence> }>()
  for (const e of entries.value ?? []) {
    const row = people.get(e.user_name) ?? { name: e.user_name, mine: e.mine, cells: new Map() }
    row.cells.set(e.day, e)
    people.set(e.user_name, row)
  }
  return [...people.values()].sort((a, b) =>
    a.mine === b.mine ? a.name.localeCompare(b.name, 'de') : a.mine ? -1 : 1,
  )
})

const countOn = (d: string) => (entries.value ?? []).filter((e) => e.day === d).length

function openDay(d: string) {
  selectedDay.value = d
  navigate('buchen')
}

watch(monday, load)
useLiveChanges(({ kinds, days, resync }) => {
  const week = workweek(monday.value)
  if (resync || kinds.has('resources') || [...days].some((d) => week.includes(d))) load()
})
onMounted(async () => {
  const res = await tryApi<{ desks: Desk[] }>('GET', '/resources')
  deskCount.value = res?.desks.length ?? 0
  load()
})
</script>

<template>
  <div class="page-head">
    <div>
      <h1>Wer ist wann im Büro?</h1>
      <p class="muted">Gebuchte Arbeitsplätze der Woche – praktisch zum Abstimmen im Team.</p>
    </div>
    <div class="daypicker__week">
      <button class="btn btn--icon" aria-label="Vorherige Woche" @click="monday = addDays(monday, -7)">
        <AppIcon name="chevron-left" />
      </button>
      <span class="daypicker__label">
        <strong>KW {{ isoWeek(monday) }}</strong>
        <span class="muted">{{ monthLabel(days) }}</span>
      </span>
      <button class="btn btn--icon" aria-label="Nächste Woche" @click="monday = addDays(monday, 7)">
        <AppIcon name="chevron-right" />
      </button>
      <button
        class="btn btn--secondary btn--sm"
        :disabled="monday === workweek(firstWorkday())[0]"
        @click="monday = workweek(firstWorkday())[0]"
      >
        Diese Woche
      </button>
    </div>
  </div>

  <div v-if="!entries" class="skeleton skeleton--timeline" />

  <div v-else class="card week">
    <div class="week__scroll">
      <table class="week__table">
        <thead>
          <tr>
            <th scope="col" class="week__person">Person</th>
            <th
              v-for="d in days"
              :key="d"
              scope="col"
              :class="{ 'week__day--today': d === todayIso, 'week__day--past': d < todayIso }"
            >
              <button class="week__dayhead" @click="openDay(d)">
                <span class="daystrip__wd">{{ weekdayShort(d) }}</span>
                <span class="daystrip__date">{{ dayMonth(d) }}</span>
                <span class="week__count">{{ countOn(d) }}/{{ deskCount }}</span>
                <span class="visually-hidden">: {{ formatLong(d) }}, {{ countOn(d) }} von {{ deskCount }} Plätzen belegt – auf der Buchungsseite öffnen</span>
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.name" :class="{ 'week__row--mine': row.mine }">
            <th scope="row" class="week__person">
              <span class="avatar avatar--sm" :class="{ 'avatar--primary': row.mine }">
                {{ initials(row.name) }}
              </span>
              <span class="week__name">{{ row.mine ? `${row.name} (du)` : row.name }}</span>
              <span class="week__name--short">{{ row.mine ? 'Du' : firstName(row.name) }}</span>
            </th>
            <td v-for="d in days" :key="d" :class="{ 'week__day--past': d < todayIso }">
              <span v-if="row.cells.get(d)" class="week__chip" :class="{ 'week__chip--mine': row.mine }">
                <span class="week__desk">{{ row.cells.get(d)!.desk_name }}</span>
                <span class="week__desk--short">
                  {{ row.cells.get(d)!.desk_name.replace(/^Platz\s*/, 'P') }}
                </span>
              </span>
              <span v-else class="week__empty" aria-label="nicht im Büro">–</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p v-if="!rows.length" class="week__none muted">
      In dieser Woche hat noch niemand einen Platz gebucht.
    </p>
  </div>
</template>
