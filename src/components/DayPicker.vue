<script setup lang="ts">
// Datumsauswahl: Wochenleiste Mo–Fr mit Belegung, Wochenwechsel, „Heute“ und Kalender.
import { computed, nextTick, ref } from 'vue'
import {
  addDays,
  dayMonth,
  firstWorkday,
  formatLong,
  isoWeek,
  isWeekend,
  monthLabel,
  relativeDay,
  shiftWorkday,
  today,
  weekdayShort,
  workweek,
} from '../lib/dates'
import type { DayOverview } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  overview: DayOverview[]
  deskCount: number
  /** Letzter buchbarer Tag laut Regeln (null = unbegrenzt) */
  lastBookableDay: string | null
}>()
const day = defineModel<string>({ required: true })

const strip = ref<HTMLElement>()
const dateInput = ref<HTMLInputElement>()

const week = computed(() => workweek(day.value))
const todayIso = computed(() => today())
const relative = computed(() => relativeDay(day.value))

function info(d: string) {
  const o = props.overview.find((x) => x.day === d)
  const booked = o?.booked ?? 0
  const mine = Boolean(o?.myDesk || o?.myRooms)
  const ratio = props.deskCount ? booked / props.deskCount : 0
  const holiday = o?.holiday ?? null
  const tooFar = !!props.lastBookableDay && d > props.lastBookableDay
  return { booked, mine, ratio, holiday, tooFar }
}

function ariaLabel(d: string) {
  const { booked, mine, holiday, tooFar } = info(d)
  const parts = [formatLong(d)]
  if (holiday) parts.push(`Feiertag: ${holiday}`)
  else if (tooFar) parts.push('noch nicht buchbar')
  else parts.push(`${booked} von ${props.deskCount} Plätzen belegt`)
  if (mine) parts.push('du hast hier eine Buchung')
  return parts.join(', ')
}

function shiftWeek(direction: 1 | -1) {
  const target = addDays(day.value, 7 * direction)
  day.value = isWeekend(target) ? workweek(target)[0] : target
}

async function onStripKey(e: KeyboardEvent) {
  const moves: Record<string, () => string> = {
    ArrowLeft: () => shiftWorkday(day.value, -1),
    ArrowRight: () => shiftWorkday(day.value, 1),
    Home: () => week.value[0],
    End: () => week.value[4],
  }
  const move = moves[e.key]
  if (!move) return
  e.preventDefault()
  day.value = move()
  await nextTick()
  strip.value?.querySelector<HTMLButtonElement>('[aria-current="date"]')?.focus()
}

function openCalendar() {
  const input = dateInput.value
  if (!input) return
  try {
    input.showPicker()
  } catch {
    input.focus()
  }
}

function onDateInput(e: Event) {
  const value = (e.target as HTMLInputElement).value
  if (value) day.value = value
}
</script>

<template>
  <nav class="daypicker" aria-label="Tag auswählen">
    <div class="daypicker__bar">
      <div class="daypicker__week">
        <button class="btn btn--icon" aria-label="Vorherige Woche" @click="shiftWeek(-1)">
          <AppIcon name="chevron-left" />
        </button>
        <span class="daypicker__label">
          <strong>KW {{ isoWeek(week[0]) }}</strong>
          <span class="muted">{{ monthLabel(week) }}</span>
        </span>
        <button class="btn btn--icon" aria-label="Nächste Woche" @click="shiftWeek(1)">
          <AppIcon name="chevron-right" />
        </button>
      </div>

      <div class="daypicker__tools">
        <button
          class="btn btn--secondary btn--sm"
          :disabled="day === firstWorkday()"
          @click="day = firstWorkday()"
        >
          Heute
        </button>
        <span class="daypicker__calendar">
          <button class="btn btn--icon" aria-label="Datum im Kalender wählen" @click="openCalendar">
            <AppIcon name="calendar" />
          </button>
          <input
            ref="dateInput"
            type="date"
            class="visually-hidden"
            tabindex="-1"
            aria-hidden="true"
            :value="day"
            @change="onDateInput"
          />
        </span>
      </div>
    </div>

    <div ref="strip" class="daystrip" @keydown="onStripKey">
      <button
        v-for="d in week"
        :key="d"
        class="daystrip__day"
        :class="{
          'daystrip__day--selected': d === day,
          'daystrip__day--today': d === todayIso,
          'daystrip__day--past': d < todayIso,
          'daystrip__day--closed': info(d).holiday || info(d).tooFar,
        }"
        :title="info(d).holiday ?? (info(d).tooFar ? 'Noch nicht buchbar' : undefined)"
        :aria-current="d === day ? 'date' : undefined"
        :tabindex="d === day || (!week.includes(day) && d === week[0]) ? 0 : -1"
        @click="day = d"
      >
        <span class="daystrip__wd">{{ weekdayShort(d) }}</span>
        <span class="daystrip__date">{{ dayMonth(d) }}</span>
        <!-- Sichtbarer Text bleibt der Name (Sprachsteuerung), Details nur für Screenreader -->
        <span class="visually-hidden">: {{ ariaLabel(d) }}</span>
        <span v-if="info(d).holiday" class="daystrip__tag" aria-hidden="true">Feiertag</span>
        <span v-else class="daystrip__meter" aria-hidden="true">
          <span
            :class="{ 'daystrip__meter--full': info(d).ratio >= 1 }"
            :style="{ width: `${Math.round(info(d).ratio * 100)}%` }"
          />
        </span>
        <span v-if="info(d).mine" class="daystrip__mine" aria-hidden="true" />
      </button>
    </div>

    <p class="daypicker__current">
      <strong>{{ formatLong(day) }}</strong>
      <span v-if="relative" class="chip">{{ relative }}</span>
    </p>
  </nav>
</template>
