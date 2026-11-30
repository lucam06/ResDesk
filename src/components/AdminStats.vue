<script setup lang="ts">
// Verwaltung → Auslastung: Wie gut werden Plätze und Raum genutzt? (nur Zählungen, keine Personen)
import { computed, onMounted, ref, watch } from 'vue'
import { tryApi } from '../lib/api'
import { formatMedium } from '../lib/dates'
import AppIcon from './AppIcon.vue'
import ColumnChart from './ColumnChart.vue'

interface Stats {
  from: string
  to: string
  workdays: number
  deskCount: number
  occupancy: number | null
  byWeekday: { weekday: number; occupancy: number | null; days: number }[]
  byDesk: { id: string; name: string; booked: number; occupancy: number | null }[]
  byWeek: { week: string; from: string; occupancy: number | null; days: number }[]
  roomHours: number
  releases: number
}

const RANGES = [4, 8, 12, 26, 52]
const WEEKDAYS = ['', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag']

const weeks = ref(8)
const stats = ref<Stats | null>(null)
const loading = ref(false)
const showTable = ref(false)

async function load() {
  loading.value = true
  const res = await tryApi<Stats>('GET', `/admin/stats?weeks=${weeks.value}`)
  loading.value = false
  if (res) stats.value = res
}

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)} %`)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

const busiest = computed(() => {
  const list = stats.value?.byWeekday.filter((w) => w.occupancy !== null) ?? []
  if (!list.length) return null
  return list.reduce((a, b) => ((b.occupancy ?? 0) > (a.occupancy ?? 0) ? b : a))
})

const weekdayColumns = computed(() =>
  (stats.value?.byWeekday ?? []).map((w) => ({
    key: String(w.weekday),
    label: WEEKDAYS[w.weekday].slice(0, 2),
    name: WEEKDAYS[w.weekday],
    value: w.occupancy,
    detail: plural(w.days, 'Arbeitstag', 'Arbeitstage'),
  })),
)

const weekColumns = computed(() =>
  (stats.value?.byWeek ?? []).map((w) => ({
    key: w.week,
    label: String(Number(w.week.slice(6))),
    name: `KW ${Number(w.week.slice(6))}`,
    value: w.occupancy,
    detail: `ab ${formatMedium(w.from)}, ${plural(w.days, 'Arbeitstag', 'Arbeitstage')}`,
  })),
)

const hasData = computed(() => (stats.value?.occupancy ?? 0) > 0 || (stats.value?.roomHours ?? 0) > 0)

watch(weeks, load)
onMounted(load)
</script>

<template>
  <!-- Zeitraum: eine Zeile über allem, gilt für alle Zahlen darunter -->
  <div class="stats-filter" role="group" aria-label="Zeitraum">
    <span class="equip-filter__label">Zeitraum:</span>
    <button
      v-for="w in RANGES"
      :key="w"
      type="button"
      class="chip-btn"
      :aria-pressed="weeks === w"
      @click="weeks = w"
    >
      {{ w < 52 ? `${w} Wochen` : '1 Jahr' }}
    </button>
    <button type="button" class="btn btn--ghost btn--sm stats-filter__table" :aria-pressed="showTable" @click="showTable = !showTable">
      <AppIcon name="list" :size="16" />{{ showTable ? 'Diagramme' : 'Als Tabelle' }}
    </button>
  </div>

  <div v-if="!stats" class="skeleton skeleton--plan" />

  <div v-else class="stats stack" :class="{ 'stats--loading': loading }" :aria-busy="loading">
    <p class="hint">
      {{ formatMedium(stats.from) }} bis {{ formatMedium(stats.to) }} ·
      {{ plural(stats.workdays, 'Arbeitstag', 'Arbeitstage') }} · {{ plural(stats.deskCount, 'Platz', 'Plätze') }}.
      Gezählt wird nur, ob ein Platz belegt war – ohne Personen.
    </p>

    <!-- Kennzahlen -->
    <div class="kpis">
      <div class="kpi card">
        <span class="kpi__label">Ø Platzauslastung</span>
        <span class="kpi__value">{{ pct(stats.occupancy) }}</span>
      </div>
      <div class="kpi card">
        <span class="kpi__label">Stärkster Wochentag</span>
        <span class="kpi__value">{{ busiest && busiest.occupancy ? WEEKDAYS[busiest.weekday] : '–' }}</span>
        <span v-if="busiest && busiest.occupancy" class="kpi__note">{{ pct(busiest.occupancy) }} belegt</span>
      </div>
      <div class="kpi card">
        <span class="kpi__label">Raum gebucht</span>
        <span class="kpi__value">{{ stats.roomHours.toLocaleString('de-DE') }} Std</span>
      </div>
      <div class="kpi card">
        <span class="kpi__label">Freigaben ohne Check-in</span>
        <span class="kpi__value">{{ stats.releases }}</span>
      </div>
    </div>

    <div v-if="!hasData" class="card empty-state">
      <span class="empty-state__icon empty-state__icon--primary"><AppIcon name="chart" :size="28" /></span>
      <h2>Noch keine Daten</h2>
      <p class="muted">Im gewählten Zeitraum gab es keine Buchungen.</p>
    </div>

    <template v-else-if="!showTable">
      <div class="page-grid page-grid--even">
        <section class="card stack" aria-labelledby="st-weekday">
          <h2 id="st-weekday" class="section-title">Auslastung nach Wochentag</h2>
          <ColumnChart title="Auslastung der Plätze nach Wochentag" :columns="weekdayColumns" />
        </section>

        <section class="card stack" aria-labelledby="st-week">
          <h2 id="st-week" class="section-title">Verlauf pro Kalenderwoche</h2>
          <ColumnChart title="Auslastung der Plätze pro Kalenderwoche" :columns="weekColumns" label-last />
        </section>
      </div>

      <section class="card stack" aria-labelledby="st-desk">
        <h2 id="st-desk" class="section-title">Auslastung pro Platz</h2>
        <ul class="meters">
          <li v-for="d in stats.byDesk" :key="d.id" class="meter">
            <span class="meter__name">{{ d.name }}</span>
            <span
              class="meter__track"
              role="img"
              :aria-label="`${d.name}: ${pct(d.occupancy)}, an ${plural(d.booked, 'Tag', 'Tagen')} belegt`"
              :title="`An ${plural(d.booked, 'Tag', 'Tagen')} belegt`"
            >
              <span class="meter__fill" :style="{ width: `${(d.occupancy ?? 0) * 100}%` }" />
            </span>
            <span class="meter__value">{{ pct(d.occupancy) }}</span>
          </li>
        </ul>
      </section>
    </template>

    <!-- Tabellenansicht: alle Werte ohne Hover -->
    <template v-else>
      <section class="card stack" aria-labelledby="tb-weekday">
        <h2 id="tb-weekday" class="section-title">Nach Wochentag</h2>
        <table class="data-table">
          <thead><tr><th scope="col">Wochentag</th><th scope="col">Arbeitstage</th><th scope="col">Auslastung</th></tr></thead>
          <tbody>
            <tr v-for="w in stats.byWeekday" :key="w.weekday">
              <td>{{ WEEKDAYS[w.weekday] }}</td><td class="tabular">{{ w.days }}</td><td class="tabular">{{ pct(w.occupancy) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="card stack" aria-labelledby="tb-week">
        <h2 id="tb-week" class="section-title">Pro Woche</h2>
        <table class="data-table">
          <thead><tr><th scope="col">Woche</th><th scope="col">Ab</th><th scope="col">Arbeitstage</th><th scope="col">Auslastung</th></tr></thead>
          <tbody>
            <tr v-for="w in stats.byWeek" :key="w.week">
              <td>KW {{ Number(w.week.slice(6)) }}</td><td>{{ formatMedium(w.from) }}</td>
              <td class="tabular">{{ w.days }}</td><td class="tabular">{{ pct(w.occupancy) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
      <section class="card stack" aria-labelledby="tb-desk">
        <h2 id="tb-desk" class="section-title">Pro Platz</h2>
        <table class="data-table">
          <thead><tr><th scope="col">Platz</th><th scope="col">Belegte Tage</th><th scope="col">Auslastung</th></tr></thead>
          <tbody>
            <tr v-for="d in stats.byDesk" :key="d.id">
              <td>{{ d.name }}</td><td class="tabular">{{ d.booked }}</td><td class="tabular">{{ pct(d.occupancy) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
