<script setup lang="ts">
// Anmeldung: per Einmal-Code an die E-Mail (Standard) oder – falls festgelegt – per Passwort.
import { nextTick, ref, watch } from 'vue'
import { api, ApiError } from '../lib/api'
import AppIcon from './AppIcon.vue'

const emit = defineEmits<{ 'logged-in': [] }>()

type Method = 'code' | 'password'
const METHOD_KEY = 'resdesk_login_method' // zuletzt gewählte Methode merken

const method = ref<Method>(localStorage.getItem(METHOD_KEY) === 'password' ? 'password' : 'code')
const email = ref('')
const code = ref('')
const password = ref('')
const showPassword = ref(false)
const step = ref<'email' | 'code'>('email')
const busy = ref(false)
const error = ref('')
const codeInput = ref<HTMLInputElement>()

/** Nur Ziffern, höchstens 8: ein beim Einfügen mitkopiertes Leerzeichen stört so nicht */
function onCodeInput(event: Event) {
  const input = event.target as HTMLInputElement
  code.value = input.value.replace(/\D/g, '').slice(0, 8)
  input.value = code.value
}
const emailInput = ref<HTMLInputElement>()

watch(method, (m) => {
  localStorage.setItem(METHOD_KEY, m)
  error.value = ''
  step.value = 'email'
})

async function attempt(action: () => Promise<void>) {
  busy.value = true
  error.value = ''
  try {
    await action()
  } catch (err) {
    error.value = err instanceof ApiError ? err.message : 'Server nicht erreichbar.'
  } finally {
    busy.value = false
  }
}

const sendCode = () =>
  attempt(async () => {
    await api('POST', '/auth/request-code', { email: email.value })
    code.value = ''
    step.value = 'code'
    await nextTick()
    codeInput.value?.focus()
  })

const verifyCode = () =>
  attempt(async () => {
    await api('POST', '/auth/verify', { email: email.value, code: code.value })
    emit('logged-in')
  })

const loginWithPassword = () =>
  attempt(async () => {
    try {
      await api('POST', '/auth/login', { email: email.value, password: password.value })
    } finally {
      password.value = ''
    }
    emit('logged-in')
  })

async function changeEmail() {
  step.value = 'email'
  error.value = ''
  await nextTick()
  emailInput.value?.focus()
}
</script>

<template>
  <div class="login">
    <section class="card login__card" aria-labelledby="login-title">
      <div class="login__head">
        <span class="brand__mark brand__mark--lg"><AppIcon name="logo" :size="30" /></span>
        <h1 id="login-title">Bei ResDesk anmelden</h1>
        <p class="muted">Arbeitsplätze und Silent Room der Abteilung buchen.</p>
      </div>

      <div class="segmented" role="radiogroup" aria-label="Anmeldeart">
        <button
          type="button"
          role="radio"
          class="segmented__option"
          :aria-checked="method === 'code'"
          @click="method = 'code'"
        >
          <AppIcon name="mail" :size="16" />Code per E-Mail
        </button>
        <button
          type="button"
          role="radio"
          class="segmented__option"
          :aria-checked="method === 'password'"
          @click="method = 'password'"
        >
          <AppIcon name="key" :size="16" />Passwort
        </button>
      </div>

      <!-- Anmeldung per Code -->
      <template v-if="method === 'code'">
        <ol class="steps" aria-label="Fortschritt">
          <li :class="{ 'steps__item--active': step === 'email', 'steps__item--done': step === 'code' }">
            E-Mail
          </li>
          <li :class="{ 'steps__item--active': step === 'code' }">Code</li>
        </ol>

        <form v-if="step === 'email'" class="form" @submit.prevent="sendCode">
          <div class="field">
            <label for="email">Firmen-E-Mail</label>
            <input
              id="email"
              ref="emailInput"
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="vorname.nachname@firma.de"
              required
              autofocus
            />
          </div>
          <button type="submit" class="btn btn--primary btn--block" :disabled="busy">
            {{ busy ? 'Wird gesendet …' : 'Code per E-Mail senden' }}
          </button>
        </form>

        <form v-else class="form" @submit.prevent="verifyCode">
          <div class="notice notice--info">
            <AppIcon name="mail" />
            <p>
              Falls <strong>{{ email }}</strong> freigeschaltet ist, kommt gleich eine E-Mail mit
              einem 8-stelligen Code. Schau auch im Spam-Ordner nach.
            </p>
          </div>
          <div class="field">
            <label for="code">Code</label>
            <input
              id="code"
              ref="codeInput"
              :value="code"
              class="code-input"
              inputmode="numeric"
              autocomplete="one-time-code"
              pattern="[0-9]{8}"
              placeholder="••••••••"
              @input="onCodeInput"
              required
            />
          </div>
          <button type="submit" class="btn btn--primary btn--block" :disabled="busy">
            {{ busy ? 'Wird geprüft …' : 'Anmelden' }}
          </button>
          <button type="button" class="btn btn--ghost btn--block" @click="changeEmail">
            Andere E-Mail verwenden
          </button>
        </form>
      </template>

      <!-- Anmeldung per Passwort -->
      <form v-else class="form" @submit.prevent="loginWithPassword">
        <div class="field">
          <label for="pw-email">Firmen-E-Mail</label>
          <input
            id="pw-email"
            v-model="email"
            type="email"
            autocomplete="username"
            placeholder="vorname.nachname@firma.de"
            required
          />
        </div>
        <div class="field">
          <label for="pw-password">Passwort</label>
          <div class="password-field">
            <input
              id="pw-password"
              v-model="password"
              :type="showPassword ? 'text' : 'password'"
              autocomplete="current-password"
              required
            />
            <button
              type="button"
              class="password-field__toggle"
              :aria-label="showPassword ? 'Passwort verbergen' : 'Passwort anzeigen'"
              :aria-pressed="showPassword"
              @click="showPassword = !showPassword"
            >
              <AppIcon :name="showPassword ? 'eye-off' : 'eye'" :size="18" />
            </button>
          </div>
        </div>
        <button type="submit" class="btn btn--primary btn--block" :disabled="busy">
          {{ busy ? 'Wird geprüft …' : 'Anmelden' }}
        </button>
        <p class="hint login__hint">
          Noch kein Passwort oder vergessen? Melde dich per Code an und lege es unter
          <strong>Einstellungen</strong> fest.
        </p>
      </form>

      <p v-if="error" class="notice notice--error" role="alert">
        <AppIcon name="alert" />
        {{ error }}
      </p>
    </section>
  </div>
</template>
