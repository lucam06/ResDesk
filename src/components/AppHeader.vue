<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { href, view, type View } from '../lib/router'
import type { IconName } from '../lib/icons'
import type { Member } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ member: Member | null }>()
const emit = defineEmits<{ logout: [] }>()

const nav = computed(() => {
  const items: { view: View; label: string; short: string; icon: IconName }[] = [
    { view: 'buchen', label: 'Buchen', short: 'Buchen', icon: 'calendar' },
    { view: 'meine', label: 'Meine Buchungen', short: 'Meine', icon: 'list' },
    { view: 'woche', label: 'Woche', short: 'Woche', icon: 'users' },
  ]
  if (props.member?.is_admin) {
    items.push({ view: 'admin', label: 'Admin', short: 'Admin', icon: 'shield' })
  }
  return items
})

const open = ref(false)
const root = ref<HTMLElement>()

const initials = computed(() =>
  (props.member?.display_name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase(),
)

function onPointerDown(e: PointerEvent) {
  if (!root.value?.contains(e.target as Node)) open.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape') open.value = false
}

function logout() {
  open.value = false
  emit('logout')
}

onMounted(() => {
  document.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('keydown', onKeydown)
})
onUnmounted(() => {
  document.removeEventListener('pointerdown', onPointerDown)
  document.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <header class="appbar">
    <div class="appbar__inner">
      <a class="brand" :href="href('buchen')">
        <span class="brand__mark"><AppIcon name="logo" :size="20" /></span>
        ResDesk
      </a>

      <nav v-if="member" class="appnav" aria-label="Hauptnavigation">
        <a
          v-for="item in nav"
          :key="item.view"
          class="appnav__link"
          :href="href(item.view)"
          :aria-current="view === item.view ? 'page' : undefined"
        >
          <AppIcon :name="item.icon" :size="16" />
          <span class="appnav__long">{{ item.label }}</span>
          <span class="appnav__short" aria-hidden="true">{{ item.short }}</span>
        </a>
      </nav>

      <div v-if="member" ref="root" class="usermenu">
        <button
          class="usermenu__trigger"
          :aria-expanded="open"
          aria-haspopup="menu"
          @click="open = !open"
        >
          <span class="avatar avatar--primary">{{ initials }}</span>
          <span class="usermenu__name">{{ member.display_name }}</span>
          <AppIcon name="chevron-down" :size="16" />
        </button>

        <Transition name="pop">
          <div v-if="open" class="usermenu__panel" role="menu">
            <div class="usermenu__who">
              <strong>{{ member.display_name }}</strong>
              <span class="muted">{{ member.email }}</span>
            </div>
            <a
              class="usermenu__item"
              role="menuitem"
              :href="href('einstellungen')"
              @click="open = false"
            >
              <AppIcon name="settings" :size="16" />
              Einstellungen
            </a>
            <button class="usermenu__item" role="menuitem" @click="logout">
              <AppIcon name="logout" :size="16" />
              Abmelden
            </button>
          </div>
        </Transition>
      </div>
    </div>
  </header>
</template>
