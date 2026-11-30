<script setup lang="ts">
import { dismissToast, toasts, type Toast } from '../lib/toast'
import AppIcon from './AppIcon.vue'

function runAction(toast: Toast) {
  dismissToast(toast.id)
  toast.action?.run()
}
</script>

<template>
  <div class="toasts" aria-live="polite">
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="`toast--${toast.kind}`"
        :role="toast.kind === 'error' ? 'alert' : 'status'"
      >
        <AppIcon :name="toast.kind === 'error' ? 'alert' : toast.kind === 'info' ? 'info' : 'check'" />
        <span class="toast__text">{{ toast.text }}</span>
        <button v-if="toast.action" class="toast__action" @click="runAction(toast)">
          <AppIcon name="undo" :size="16" />
          {{ toast.action.label }}
        </button>
        <button class="toast__close" aria-label="Meldung schließen" @click="dismissToast(toast.id)">
          <AppIcon name="x" :size="16" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
