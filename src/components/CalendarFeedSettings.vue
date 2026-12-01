<script setup lang="ts">
// Einstellungen → Kalender-Abo: persönliche Adresse, die Kalender-Apps regelmäßig abrufen
import { computed, onMounted, ref } from 'vue'
import { tryApi } from '../lib/api'
import { showToast } from '../lib/toast'
import AppIcon from './AppIcon.vue'

const token = ref<string | null>(null)
const loaded = ref(false)
const busy = ref(false)
const urlInput = ref<HTMLInputElement>()

const httpsUrl = computed(() => (token.value ? `${location.origin}/api/calendar/${token.value}.ics` : ''))
/** webcal:// öffnet direkt die Kalender-App (Outlook, Apple Kalender) */
const webcalUrl = computed(() => httpsUrl.value.replace(/^https?:/, 'webcal:'))

async function load() {
  const res = await tryApi<{ token: string | null }>('GET', '/calendar-feed')
  if (res) token.value = res.token
  loaded.value = true
}

async function create(renew = false) {
  if (renew && !confirm('Neue Adresse erzeugen? Kalender, die die alte Adresse abonniert haben, bekommen dann keine Aktualisierungen mehr.')) return
  busy.value = true
  const res = await tryApi<{ token: string }>('POST', '/calendar-feed')
  busy.value = false
  if (!res) return
  token.value = res.token
  showToast(renew ? 'Neue Abo-Adresse erzeugt' : 'Abo-Adresse erstellt')
}

async function remove() {
  if (!confirm('Kalender-Abo beenden? Die Adresse funktioniert danach nicht mehr.')) return
  busy.value = true
  const ok = await tryApi('DELETE', '/calendar-feed')
  busy.value = false
  if (!ok) return
  token.value = null
  showToast('Kalender-Abo beendet')
}

async function copy() {
  try {
    await navigator.clipboard.writeText(httpsUrl.value)
    showToast('Adresse kopiert')
  } catch {
    // Ohne Zwischenablage-Zugriff: Text markieren, damit man ihn selbst kopieren kann
    urlInput.value?.select()
    showToast('Adresse markiert – mit Strg+C kopieren', 'info')
  }
}

onMounted(load)
</script>

<template>
  <section class="card stack" aria-labelledby="set-feed">
    <div class="panel__head">
      <h2 id="set-feed" class="section-title"><AppIcon name="calendar" />Kalender-Abo</h2>
      <span v-if="loaded" class="badge" :class="token ? 'badge--success' : 'badge--neutral'">
        {{ token ? 'aktiv' : 'aus' }}
      </span>
    </div>
    <p class="hint">
      Deine Buchungen erscheinen automatisch in Outlook, Apple oder Google Kalender und bleiben
      aktuell – auch Stornierungen. Kalender-Apps fragen etwa stündlich nach.
    </p>

    <template v-if="loaded && token">
      <div class="field">
        <label for="feed-url">Deine persönliche Abo-Adresse</label>
        <div class="copy-field">
          <input id="feed-url" ref="urlInput" :value="httpsUrl" readonly @focus="urlInput?.select()" />
          <button type="button" class="btn btn--secondary" @click="copy">Kopieren</button>
        </div>
      </div>
      <p class="notice notice--warning">
        <AppIcon name="key" />
        Wer diese Adresse kennt, sieht deine Buchungen. Gib sie nicht weiter.
      </p>
      <div class="feed-actions">
        <a class="btn btn--primary" :href="webcalUrl">
          <AppIcon name="calendar" :size="16" />In Kalender-App öffnen
        </a>
        <button type="button" class="btn btn--ghost" :disabled="busy" @click="create(true)">
          Neue Adresse erzeugen
        </button>
        <button type="button" class="btn btn--ghost btn--danger" :disabled="busy" @click="remove">
          Abo beenden
        </button>
      </div>
      <details class="feed-help">
        <summary>So abonnierst du den Kalender</summary>
        <ul>
          <li><strong>Outlook:</strong> Kalender → Kalender hinzufügen → Aus dem Internet abonnieren → Adresse einfügen.</li>
          <li><strong>Apple Kalender:</strong> „In Kalender-App öffnen“ oder Ablage → Neues Kalenderabonnement.</li>
          <li><strong>Google Kalender:</strong> Weitere Kalender (+) → Per URL → Adresse einfügen.</li>
        </ul>
      </details>
    </template>

    <button v-else-if="loaded" type="button" class="btn btn--secondary" :disabled="busy" @click="create()">
      <AppIcon name="plus" :size="16" />Abo-Adresse erstellen
    </button>
  </section>
</template>
