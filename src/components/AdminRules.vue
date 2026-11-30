<script setup lang="ts">
// Verwaltung → Regeln: Vorausbuchung, Raumdauer, Feiertage
import { computed, onMounted, reactive, ref } from 'vue'
import { tryApi } from '../lib/api'
import { formatDuration } from '../lib/dates'
import { showToast } from '../lib/toast'
import AppIcon from './AppIcon.vue'

interface Rules {
  maxDaysAhead: number | null
  maxRoomMinutes: number | null
  holidayState: string | null
  checkInRequired: boolean
  checkInUntil: string
}

const loaded = ref(false)
const busy = ref(false)
const states = ref<Record<string, string>>({})
const form = reactive<Rules>({
  maxDaysAhead: null,
  maxRoomMinutes: null,
  holidayState: null,
  checkInRequired: false,
  checkInUntil: '10:00',
})

/** Mögliche Check-in-Fristen 08:00–12:00 im Halbstundenraster */
const CHECKIN_TIMES = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '12:00']
const saved = ref('')

const ROOM_OPTIONS = [30, 60, 90, 120, 180, 240]
const DAYS_OPTIONS = [7, 14, 21, 28, 42, 60, 90]

const dirty = computed(() => loaded.value && JSON.stringify(form) !== saved.value)

function apply(rules: Rules) {
  Object.assign(form, rules)
  saved.value = JSON.stringify(form)
}

async function load() {
  const res = await tryApi<{ rules: Rules; states: Record<string, string> }>('GET', '/admin/rules')
  if (!res) return
  states.value = res.states
  apply(res.rules)
  loaded.value = true
}

async function save() {
  busy.value = true
  const res = await tryApi<{ rules: Rules }>('PUT', '/admin/rules', { ...form })
  busy.value = false
  if (!res) return
  apply(res.rules)
  showToast('Regeln gespeichert')
}

/** Leere Auswahl = unbegrenzt */
const asNumber = (v: string) => (v === '' ? null : Number(v))

onMounted(load)
</script>

<template>
  <div v-if="!loaded" class="skeleton skeleton--card" />

  <form v-else class="settings stack" @submit.prevent="save">
    <section class="card stack" aria-labelledby="rule-ahead">
      <h2 id="rule-ahead" class="section-title"><AppIcon name="calendar" />Vorausbuchung</h2>
      <div class="field">
        <label for="max-days">Wie weit im Voraus darf gebucht werden?</label>
        <select
          id="max-days"
          :value="form.maxDaysAhead ?? ''"
          @change="form.maxDaysAhead = asNumber(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Unbegrenzt</option>
          <option v-for="d in DAYS_OPTIONS" :key="d" :value="d">
            {{ d % 7 === 0 ? `${d / 7} Wochen` : `${d} Tage` }}
          </option>
        </select>
      </div>
      <p class="hint">
        Gilt für Plätze, Räume und regelmäßige Buchungen. Bestehende Buchungen bleiben erhalten.
      </p>
    </section>

    <section class="card stack" aria-labelledby="rule-room">
      <h2 id="rule-room" class="section-title"><AppIcon name="room" />Raumbuchungen</h2>
      <div class="field">
        <label for="max-room">Höchstens am Stück</label>
        <select
          id="max-room"
          :value="form.maxRoomMinutes ?? ''"
          @change="form.maxRoomMinutes = asNumber(($event.target as HTMLSelectElement).value)"
        >
          <option value="">Unbegrenzt</option>
          <option v-for="m in ROOM_OPTIONS" :key="m" :value="m">{{ formatDuration(m) }}</option>
        </select>
      </div>
      <p class="hint">Damit der Raum nicht den ganzen Tag von einer Person belegt ist.</p>
    </section>

    <section class="card stack" aria-labelledby="rule-holidays">
      <h2 id="rule-holidays" class="section-title"><AppIcon name="sun" />Feiertage</h2>
      <div class="field">
        <label for="holiday-state">Gesetzliche Feiertage sperren für</label>
        <select id="holiday-state" v-model="form.holidayState">
          <option :value="null">Keine Feiertage sperren</option>
          <option v-for="(name, code) in states" :key="code" :value="code">{{ name }}</option>
        </select>
      </div>
      <p class="hint">
        An diesen Tagen kann niemand buchen; regelmäßige Buchungen lassen sie aus. Feiertage, die
        nur in einzelnen Gemeinden gelten, sind nicht enthalten.
      </p>
    </section>

    <section class="card stack" aria-labelledby="rule-checkin">
      <h2 id="rule-checkin" class="section-title"><AppIcon name="clock" />Check-in</h2>
      <label class="switch">
        <input v-model="form.checkInRequired" type="checkbox" role="switch" />
        <span class="switch__track" aria-hidden="true" />
        <span>
          <strong>Nicht genutzte Plätze freigeben</strong>
          <span class="hint switch__hint">
            Wer bis zur Frist nicht eincheckt, verliert den Platz für den Tag und bekommt eine Mail.
            Wer am selben Tag bucht, gilt als eingecheckt.
          </span>
        </span>
      </label>
      <div v-if="form.checkInRequired" class="field">
        <label for="checkin-until">Einchecken bis</label>
        <select id="checkin-until" v-model="form.checkInUntil">
          <option v-for="t in CHECKIN_TIMES" :key="t" :value="t">{{ t }} Uhr</option>
        </select>
      </div>
    </section>

    <div class="series__buttons">
      <button type="submit" class="btn btn--primary" :disabled="busy || !dirty">
        <AppIcon name="check" :size="16" />Regeln speichern
      </button>
    </div>
  </form>
</template>
