<script setup lang="ts">
// Einstellungen → Passwort festlegen, ändern oder entfernen
import { computed, ref } from 'vue'
import { api, tryApi } from '../lib/api'
import { showToast } from '../lib/toast'
import type { Member } from '../types'
import AppIcon from './AppIcon.vue'

const PASSWORD_MIN = 10 // wie auf dem Server

const props = defineProps<{ member: Member }>()
const emit = defineEmits<{ 'update:member': [member: Member] }>()

const current = ref('')
const next = ref('')
const repeat = ref('')
const show = ref(false)
const busy = ref(false)

/** Hinweis direkt am Formular, bevor überhaupt gesendet wird */
const problem = computed(() => {
  if (!next.value) return ''
  if (next.value.length < PASSWORD_MIN) return `Mindestens ${PASSWORD_MIN} Zeichen (noch ${PASSWORD_MIN - next.value.length}).`
  if (repeat.value && repeat.value !== next.value) return 'Die beiden Passwörter stimmen nicht überein.'
  return ''
})

const canSubmit = computed(
  () =>
    !busy.value &&
    next.value.length >= PASSWORD_MIN &&
    next.value === repeat.value &&
    (!props.member.has_password || current.value.length > 0),
)

async function refreshMember() {
  const me = await api<Member>('GET', '/auth/me').catch(() => null)
  if (me) emit('update:member', me)
}

async function submit() {
  if (!canSubmit.value) return
  busy.value = true
  const had = props.member.has_password
  const ok = await tryApi('PUT', '/auth/password', {
    currentPassword: current.value || undefined,
    password: next.value,
  })
  busy.value = false
  if (!ok) return
  current.value = next.value = repeat.value = ''
  showToast(had ? 'Passwort geändert – andere Geräte wurden abgemeldet' : 'Passwort festgelegt')
  await refreshMember()
}

async function removePassword() {
  if (!confirm('Passwort entfernen? Danach meldest du dich nur noch per Code an.')) return
  busy.value = true
  const ok = await tryApi('DELETE', '/auth/password')
  busy.value = false
  if (!ok) return
  showToast('Passwort entfernt – Anmeldung nur noch per Code')
  await refreshMember()
}
</script>

<template>
  <section class="card stack" aria-labelledby="set-pw">
    <div class="panel__head">
      <h2 id="set-pw" class="section-title"><AppIcon name="key" />Passwort</h2>
      <span class="badge" :class="member.has_password ? 'badge--success' : 'badge--neutral'">
        {{ member.has_password ? 'festgelegt' : 'nicht festgelegt' }}
      </span>
    </div>
    <p class="hint">
      {{
        member.has_password
          ? 'Du kannst dich mit Passwort oder per Code anmelden.'
          : 'Optional: Mit einem Passwort meldest du dich ohne Code-Mail an. Die Anmeldung per Code bleibt immer möglich.'
      }}
    </p>

    <form class="form" @submit.prevent="submit">
      <!-- Für Passwort-Manager: zugehöriger Benutzername -->
      <input type="email" :value="member.email" autocomplete="username" class="visually-hidden" tabindex="-1" aria-hidden="true" readonly />

      <div v-if="member.has_password" class="field">
        <label for="pw-current">Aktuelles Passwort</label>
        <input
          id="pw-current"
          v-model="current"
          :type="show ? 'text' : 'password'"
          autocomplete="current-password"
          required
        />
      </div>
      <div class="field">
        <label for="pw-new">{{ member.has_password ? 'Neues Passwort' : 'Passwort' }}</label>
        <input
          id="pw-new"
          v-model="next"
          :type="show ? 'text' : 'password'"
          autocomplete="new-password"
          :minlength="PASSWORD_MIN"
          maxlength="200"
          aria-describedby="pw-problem"
          required
        />
      </div>
      <div class="field">
        <label for="pw-repeat">Wiederholen</label>
        <input
          id="pw-repeat"
          v-model="repeat"
          :type="show ? 'text' : 'password'"
          autocomplete="new-password"
          aria-describedby="pw-problem"
          required
        />
      </div>
      <p id="pw-problem" class="hint" :class="{ 'hint--warning': problem }" aria-live="polite">
        {{ problem || `Mindestens ${PASSWORD_MIN} Zeichen. Ein Satz aus mehreren Wörtern ist gut zu merken und sicher.` }}
      </p>
      <label class="checkbox"><input v-model="show" type="checkbox" />Passwörter anzeigen</label>

      <div class="series__buttons">
        <button
          v-if="member.has_password"
          type="button"
          class="btn btn--ghost btn--danger"
          :disabled="busy"
          @click="removePassword"
        >
          Passwort entfernen
        </button>
        <button type="submit" class="btn btn--primary" :disabled="!canSubmit">
          {{ member.has_password ? 'Passwort ändern' : 'Passwort festlegen' }}
        </button>
      </div>
    </form>
  </section>
</template>
