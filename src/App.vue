<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import LoginForm from './components/LoginForm.vue'
import BookingPage from './components/BookingPage.vue'

const session = ref<Session | null>(null)
const ready = ref(false)

const { data: listener } = supabase.auth.onAuthStateChange((_event, s) => {
  session.value = s
})

onMounted(async () => {
  const { data } = await supabase.auth.getSession()
  session.value = data.session
  ready.value = true
})

onUnmounted(() => listener.subscription.unsubscribe())
</script>

<template>
  <main class="container">
    <h1 class="logo">ResDesk</h1>
    <template v-if="ready">
      <BookingPage v-if="session" :session="session" />
      <LoginForm v-else />
    </template>
  </main>
</template>
