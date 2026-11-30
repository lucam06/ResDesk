<script setup lang="ts">
// Verwaltung (nur für Admins): Mitglieder, Plätze & Räume, Grundriss, Regeln, Auslastung
import { adminSection, href, type AdminSection } from '../lib/router'
import type { IconName } from '../lib/icons'
import type { Member } from '../types'
import AdminLayout from './AdminLayout.vue'
import AdminMembers from './AdminMembers.vue'
import AdminResources from './AdminResources.vue'
import AdminRules from './AdminRules.vue'
import AdminStats from './AdminStats.vue'
import AppIcon from './AppIcon.vue'

defineProps<{ member: Member }>()

const SECTIONS: { id: AdminSection; label: string; short: string; icon: IconName; text: string }[] = [
  { id: 'mitglieder', label: 'Mitglieder', short: 'Mitglieder', icon: 'users', text: 'Wer ResDesk nutzen darf' },
  { id: 'plaetze', label: 'Plätze & Räume', short: 'Plätze', icon: 'desk', text: 'Anlegen, umbenennen, löschen' },
  { id: 'grundriss', label: 'Grundriss', short: 'Grundriss', icon: 'layout', text: 'Anordnung im Büro' },
  { id: 'regeln', label: 'Regeln', short: 'Regeln', icon: 'settings', text: 'Vorausbuchung, Raumdauer, Feiertage, Check-in' },
  { id: 'auslastung', label: 'Auslastung', short: 'Zahlen', icon: 'chart', text: 'Wie gut Plätze und Raum genutzt werden' },
]
</script>

<template>
  <div class="page-head">
    <div>
      <h1>Verwaltung</h1>
      <p class="muted">{{ SECTIONS.find((s) => s.id === adminSection)?.text }}</p>
    </div>
  </div>

  <nav class="subnav" aria-label="Bereiche der Verwaltung">
    <a
      v-for="s in SECTIONS"
      :key="s.id"
      class="subnav__link"
      :href="href('admin', s.id)"
      :aria-current="adminSection === s.id ? 'page' : undefined"
    >
      <AppIcon :name="s.icon" :size="16" />
      <span class="appnav__long">{{ s.label }}</span>
      <span class="appnav__short" aria-hidden="true">{{ s.short }}</span>
    </a>
  </nav>

  <AdminMembers v-if="adminSection === 'mitglieder'" :member="member" />
  <AdminResources v-else-if="adminSection === 'plaetze'" />
  <AdminLayout v-else-if="adminSection === 'grundriss'" />
  <AdminRules v-else-if="adminSection === 'regeln'" />
  <AdminStats v-else />
</template>
