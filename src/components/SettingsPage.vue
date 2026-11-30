<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { tryApi } from '../lib/api'
import { showToast } from '../lib/toast'
import type { Desk, Member } from '../types'
import AppIcon from './AppIcon.vue'
import CalendarFeedSettings from './CalendarFeedSettings.vue'
import PasswordSettings from './PasswordSettings.vue'

const props = defineProps<{ member: Member }>()
const emit = defineEmits<{ 'update:member': [member: Member] }>()

const desks = ref<Desk[]>([])
const name = ref(props.member.display_name)
const busy = ref(false)

async function save(patch: Record<string, unknown>, message: string) {
  busy.value = true
  const updated = await tryApi<Member>('PATCH', '/me', patch)
  busy.value = false
  if (!updated) return
  emit('update:member', updated)
  showToast(message)
}

const saveName = () => save({ displayName: name.value }, 'Name gespeichert')

const saveFavorite = (e: Event) => {
  const value = (e.target as HTMLSelectElement).value || null
  save({ favoriteDesk: value }, value ? 'Lieblingsplatz gespeichert' : 'Lieblingsplatz entfernt')
}

const saveConfirmations = (e: Event) => {
  const on = (e.target as HTMLInputElement).checked
  save(
    { emailConfirmations: on },
    on ? 'Du bekommst ab jetzt Bestätigungen per E-Mail' : 'Keine Bestätigungen mehr per E-Mail',
  )
}

onMounted(async () => {
  const res = await tryApi<{ desks: Desk[] }>('GET', '/resources')
  if (res) desks.value = res.desks
})
</script>

<template>
  <div class="page-head">
    <div>
      <h1>Einstellungen</h1>
      <p class="muted">{{ member.email }}</p>
    </div>
  </div>

  <div class="settings stack">
    <section class="card stack" aria-labelledby="set-name">
      <h2 id="set-name" class="section-title"><AppIcon name="user" />Anzeigename</h2>
      <form class="inline-form" @submit.prevent="saveName">
        <input v-model="name" aria-label="Anzeigename" maxlength="80" required />
        <button class="btn btn--secondary" :disabled="busy || name.trim() === member.display_name">
          Speichern
        </button>
      </form>
      <p class="hint">So sehen dich die anderen im Grundriss und in der Wochenübersicht.</p>
    </section>

    <section class="card stack" aria-labelledby="set-fav">
      <h2 id="set-fav" class="section-title"><AppIcon name="star" />Lieblingsplatz</h2>
      <select
        aria-labelledby="set-fav"
        :value="member.favorite_desk ?? ''"
        :disabled="busy"
        @change="saveFavorite"
      >
        <option value="">Kein Lieblingsplatz</option>
        <option v-for="d in desks" :key="d.id" :value="d.id">{{ d.name }}</option>
      </select>
      <p class="hint">
        Ist er frei, kannst du ihn unter „Dein Tag“ mit einem Klick buchen. Im Grundriss ist er mit
        einem Stern markiert.
      </p>
    </section>

    <section class="card stack" aria-labelledby="set-mail">
      <h2 id="set-mail" class="section-title"><AppIcon name="mail" />Benachrichtigungen</h2>
      <label class="switch">
        <input
          type="checkbox"
          role="switch"
          :checked="member.email_confirmations"
          :disabled="busy"
          @change="saveConfirmations"
        />
        <span class="switch__track" aria-hidden="true" />
        <span>
          <strong>Bestätigung per E-Mail</strong>
          <span class="hint switch__hint">
            Bei jeder Buchung und Stornierung – mit Kalenderdatei zum Eintragen.
          </span>
        </span>
      </label>
    </section>

    <CalendarFeedSettings />

    <PasswordSettings :member="member" @update:member="emit('update:member', $event)" />
  </div>
</template>
