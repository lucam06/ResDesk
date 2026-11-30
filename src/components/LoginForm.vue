<script setup lang="ts">
// Login per Einmal-Code statt Magic Link: Microsoft Defender "Safe Links" ruft
// Links in Firmenmails vorab auf und entwertet sie dadurch. Ein Code ist davon nicht betroffen
// und funktioniert auch, wenn man die Mail auf einem anderen Gerät liest.
import { ref } from 'vue'
import { supabase } from '../lib/supabase'

const email = ref('')
const code = ref('')
const step = ref<'email' | 'code'>('email')
const busy = ref(false)
const error = ref('')

async function sendCode() {
  busy.value = true
  error.value = ''
  const { error: err } = await supabase.auth.signInWithOtp({
    email: email.value.trim().toLowerCase(),
    options: { shouldCreateUser: false },
  })
  busy.value = false
  if (err) {
    error.value = 'Code konnte nicht gesendet werden. Bist du für ResDesk freigeschaltet?'
    return
  }
  step.value = 'code'
}

async function verifyCode() {
  busy.value = true
  error.value = ''
  const { error: err } = await supabase.auth.verifyOtp({
    email: email.value.trim().toLowerCase(),
    token: code.value.trim(),
    type: 'email',
  })
  busy.value = false
  if (err) error.value = 'Der Code ist ungültig oder abgelaufen.'
}
</script>

<template>
  <section class="card login">
    <h2>Anmelden</h2>

    <form v-if="step === 'email'" @submit.prevent="sendCode">
      <label for="email">Firmen-E-Mail</label>
      <input id="email" v-model="email" type="email" autocomplete="email" required />
      <button type="submit" :disabled="busy">Code per E-Mail senden</button>
    </form>

    <form v-else @submit.prevent="verifyCode">
      <p>Wir haben einen Code an <strong>{{ email }}</strong> gesendet.</p>
      <label for="code">Code</label>
      <input
        id="code"
        v-model="code"
        inputmode="numeric"
        autocomplete="one-time-code"
        pattern="[0-9]{6,10}"
        required
      />
      <button type="submit" :disabled="busy">Anmelden</button>
      <button type="button" class="link" @click="step = 'email'">Andere E-Mail verwenden</button>
    </form>

    <p v-if="error" class="error">{{ error }}</p>
  </section>
</template>
