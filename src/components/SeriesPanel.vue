<script setup lang="ts">
// Regelmäßige Platzbuchungen: Liste der eigenen Serien + Formular zum Anlegen/Bearbeiten
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { tryApi } from '../lib/api'
import { addDays, atMinutes, dayMonth, today, weekdayShort } from '../lib/dates'
import { showToast } from '../lib/toast'
import type { Desk, DeskSeries, Member } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{
  member: Member
  desks: Desk[]
  /** Letzter buchbarer Tag laut Regeln (null = unbegrenzt) */
  lastBookableDay: string | null
}>()
const emit = defineEmits<{ changed: [] }>()

const MAX_DAYS = 120 // wie auf dem Server
const WEEKDAYS = [1, 2, 3, 4, 5]
const WEEKDAY_NAMES = ['', 'Mo', 'Di', 'Mi', 'Do', 'Fr']
const QUICK_WEEKS = [2, 4, 8, 12]

const list = ref<DeskSeries[]>([])
const busy = ref(false)

// Formular
const editing = ref<DeskSeries | null>(null)
const deskId = ref('')
const weekdays = ref<number[]>([])
const until = ref(untilForWeeks(4))
const skipped = ref<string[]>([])
const form = ref<HTMLFormElement>()

/** Letzter Werktag nach n Wochen (nicht Sa/So) */
function untilForWeeks(weeks: number) {
  let d = addDays(today(), weeks * 7 - 1)
  while ([0, 6].includes(atMinutes(d, 0).getDay())) d = addDays(d, -1)
  return d
}

/** Spätestes Enddatum: Serien-Höchstdauer bzw. Vorausbuchungs-Grenze, was früher ist */
const maxUntil = computed(() => {
  const seriesMax = addDays(today(), MAX_DAYS)
  return props.lastBookableDay && props.lastBookableDay < seriesMax ? props.lastBookableDay : seriesMax
})

/** Termine, die das Formular erzeugen würde */
const days = computed(() => {
  const result: string[] = []
  if (!until.value) return result
  for (let d = today(); d <= until.value; d = addDays(d, 1)) {
    if (weekdays.value.includes(atMinutes(d, 0).getDay())) result.push(d)
  }
  return result
})

function weekdayLabel(list: number[]) {
  return list.length === 5 ? 'Mo–Fr' : list.map((d) => WEEKDAY_NAMES[d]).join(', ')
}

const shortDate = (d: string) => `${weekdayShort(d)} ${dayMonth(d)}`

function toggleDay(d: number) {
  weekdays.value = weekdays.value.includes(d)
    ? weekdays.value.filter((x) => x !== d)
    : [...weekdays.value, d].sort()
}

function resetForm() {
  editing.value = null
  deskId.value = props.member.favorite_desk ?? props.desks[0]?.id ?? ''
  weekdays.value = []
  const fourWeeks = untilForWeeks(4)
  until.value = fourWeeks <= maxUntil.value ? fourWeeks : maxUntil.value
}

async function startEdit(s: DeskSeries) {
  editing.value = s
  deskId.value = s.desk_id
  weekdays.value = [...s.weekdays]
  until.value = s.until
  skipped.value = []
  await nextTick()
  form.value?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
}

// Plätze kommen vom Elternteil evtl. erst nach dem ersten Laden
watch(
  () => props.desks,
  () => {
    if (!deskId.value) deskId.value = props.member.favorite_desk ?? props.desks[0]?.id ?? ''
  },
)

async function load() {
  const res = await tryApi<DeskSeries[]>('GET', '/desk-series')
  if (res) list.value = res
  if (!deskId.value) resetForm()
}

interface SeriesResult {
  id: number
  booked: string[]
  skipped: string[]
}

const body = () => ({ deskId: deskId.value, weekdays: weekdays.value, until: until.value })

async function submit() {
  if (!days.value.length || busy.value) return
  busy.value = true
  const wasEditing = editing.value
  const res = wasEditing
    ? await tryApi<SeriesResult>('PUT', `/desk-series/${wasEditing.id}`, body())
    : await tryApi<SeriesResult>('POST', '/desk-series', body())
  busy.value = false
  if (!res) return

  skipped.value = res.skipped
  const n = res.booked.length
  const text = wasEditing
    ? `Serie geändert – ${n} Tag${n === 1 ? '' : 'e'} gebucht`
    : n
      ? `${n} Tag${n === 1 ? '' : 'e'} gebucht`
      : 'Kein Tag gebucht – alle Tage waren schon belegt'
  showToast(
    text,
    n || wasEditing ? 'success' : 'info',
    // Direkt nach dem Anlegen: die ganze Serie mit einem Klick zurücknehmen
    !wasEditing && n
      ? { label: 'Rückgängig', run: () => remove(res.id, false) }
      : undefined,
    'series',
  )
  resetForm()
  await refresh()
}

/** Serie beenden (alle kommenden Termine stornieren) */
async function remove(id: number, offerUndo = true) {
  const s = list.value.find((x) => x.id === id)
  busy.value = true
  const res = await tryApi<{ cancelled: number }>('DELETE', `/desk-series/${id}`)
  busy.value = false
  if (!res) return
  if (editing.value?.id === id) resetForm()
  skipped.value = []
  showToast(
    `Serie beendet – ${res.cancelled} Tag${res.cancelled === 1 ? '' : 'e'} storniert`,
    'success',
    offerUndo && s
      ? {
          label: 'Rückgängig',
          run: async () => {
            const again = await tryApi<SeriesResult>('POST', '/desk-series', {
              deskId: s.desk_id,
              weekdays: s.weekdays,
              until: s.until,
            })
            if (again) showToast('Serie wiederhergestellt', 'success', undefined, 'series')
            refresh()
          },
        }
      : undefined,
    'series',
  )
  await refresh()
}

async function refresh() {
  await load()
  emit('changed')
}

defineExpose({ load })
onMounted(load)
</script>

<template>
  <section class="card stack series" aria-labelledby="series-title">
    <h2 id="series-title" class="section-title">
      <AppIcon name="repeat" />
      Regelmäßig buchen
    </h2>

    <!-- Bestehende Serien -->
    <ul v-if="list.length" class="series__list" aria-label="Deine Serien">
      <li
        v-for="s in list"
        :key="s.id"
        class="series__item"
        :class="{ 'series__item--editing': editing?.id === s.id }"
      >
        <span class="series__text">
          <strong>{{ s.desk_name }} · {{ weekdayLabel(s.weekdays) }}</strong>
          <span class="muted">
            bis {{ shortDate(s.until) }} · {{ s.upcoming }} kommende{{ s.upcoming === 1 ? 'r' : '' }}
            Tag{{ s.upcoming === 1 ? '' : 'e' }}
          </span>
        </span>
        <span class="series__actions">
          <button class="btn btn--ghost btn--sm" :disabled="busy" @click="startEdit(s)">
            Bearbeiten
          </button>
          <button
            class="btn btn--ghost btn--sm btn--danger"
            :disabled="busy"
            :aria-label="`Serie ${s.desk_name} ${weekdayLabel(s.weekdays)} beenden`"
            @click="remove(s.id)"
          >
            Beenden
          </button>
        </span>
      </li>
    </ul>

    <!-- Formular: neue Serie bzw. Serie bearbeiten -->
    <form ref="form" class="form series__form" @submit.prevent="submit">
      <h3 class="series__formtitle">
        {{ editing ? `Serie bearbeiten: ${editing.desk_name} · ${weekdayLabel(editing.weekdays)}` : 'Neue Serie' }}
      </h3>
      <p v-if="editing" class="hint">
        Die kommenden Termine dieser Serie werden durch die neuen ersetzt. Vergangene bleiben.
      </p>
      <p v-else class="hint">
        Zum Beispiel jeden Dienstag und Donnerstag. Belegte Tage werden übersprungen.
      </p>

      <div class="field">
        <label for="series-desk">Platz</label>
        <select id="series-desk" v-model="deskId">
          <option v-for="d in desks" :key="d.id" :value="d.id">
            {{ d.name }}{{ d.id === member.favorite_desk ? ' ★' : '' }}
          </option>
        </select>
      </div>

      <fieldset class="field">
        <legend>Wochentage</legend>
        <div class="toggle-group">
          <button
            v-for="d in WEEKDAYS"
            :key="d"
            type="button"
            class="toggle"
            :aria-pressed="weekdays.includes(d)"
            @click="toggleDay(d)"
          >
            {{ WEEKDAY_NAMES[d] }}
          </button>
        </div>
      </fieldset>

      <div class="field">
        <label for="series-until">Bis einschließlich</label>
        <input id="series-until" v-model="until" type="date" :min="today()" :max="maxUntil" required />
        <div class="chips" aria-label="Schnellauswahl">
          <button
            v-for="w in QUICK_WEEKS.filter((w) => untilForWeeks(w) <= maxUntil)"
            :key="w"
            type="button"
            class="chip-btn"
            :aria-pressed="until === untilForWeeks(w)"
            @click="until = untilForWeeks(w)"
          >
            {{ w }} Wochen
          </button>
        </div>
      </div>

      <div class="series__buttons">
        <button v-if="editing" type="button" class="btn btn--secondary" @click="resetForm">
          Abbrechen
        </button>
        <button type="submit" class="btn btn--primary" :disabled="busy || !days.length">
          <template v-if="!days.length">Wochentage wählen</template>
          <template v-else-if="editing">Speichern ({{ days.length }} Tage)</template>
          <template v-else>{{ days.length }} Tage buchen</template>
        </button>
      </div>
    </form>

    <div v-if="skipped.length" class="notice notice--warning">
      <AppIcon name="info" />
      <p>
        Übersprungen (Platz belegt oder du hast dort schon einen Platz):
        {{ skipped.map(shortDate).join(', ') }}
      </p>
    </div>
  </section>
</template>
