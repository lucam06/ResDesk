<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, onUnauthorized } from './lib/api'
import { navigate, view } from './lib/router'
import { showToast } from './lib/toast'
import type { Member } from './types'
import AdminPage from './components/AdminPage.vue'
import AppHeader from './components/AppHeader.vue'
import BookingPage from './components/BookingPage.vue'
import LoginForm from './components/LoginForm.vue'
import MyBookingsPage from './components/MyBookingsPage.vue'
import SettingsPage from './components/SettingsPage.vue'
import ToastHost from './components/ToastHost.vue'
import WeekPage from './components/WeekPage.vue'

const member = ref<Member | null>(null)
const ready = ref(false)

async function loadMe() {
  member.value = await api<Member>('GET', '/auth/me').catch(() => null)
  ready.value = true
}

async function logout() {
  await api('POST', '/auth/logout').catch(() => {})
  member.value = null
  navigate('buchen')
}

function sessionExpired() {
  if (!member.value) return
  member.value = null
  showToast('Deine Sitzung ist abgelaufen. Bitte melde dich neu an.', 'info')
}

onUnauthorized(sessionExpired)
onMounted(loadMe)
</script>

<template>
  <AppHeader :member="member" @logout="logout" />
  <main class="container">
    <template v-if="ready">
      <LoginForm v-if="!member" @logged-in="loadMe" />
      <MyBookingsPage v-else-if="view === 'meine'" :member="member" />
      <WeekPage v-else-if="view === 'woche'" />
      <SettingsPage
        v-else-if="view === 'einstellungen'"
        :member="member"
        @update:member="member = $event"
      />
      <AdminPage v-else-if="view === 'admin' && member.is_admin" :member="member" />
      <BookingPage v-else :member="member" @unauthorized="sessionExpired" />
    </template>
  </main>
  <ToastHost />
</template>
