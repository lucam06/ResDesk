<script setup lang="ts">
// Verwaltung → Plätze & Räume
import { onMounted, reactive, ref } from 'vue'
import { tryApi } from '../lib/api'
import { href } from '../lib/router'
import { useAction } from '../lib/useAction'
import type { Desk, Resources, Room } from '../types'
import AppIcon from './AppIcon.vue'

const desks = ref<Desk[]>([])
const rooms = ref<Room[]>([])
const forms = reactive({ desks: { id: '', name: '' }, rooms: { id: '', name: '' } })

type Kind = 'desks' | 'rooms'
const KINDS: Kind[] = ['desks', 'rooms']
const items = (kind: Kind): (Desk | Room)[] => (kind === 'desks' ? desks.value : rooms.value)
const placed = (item: Desk | Room) => item.plan_col !== null

async function load() {
  const r = await tryApi<Resources>('GET', '/resources')
  if (!r) return
  desks.value = r.desks
  rooms.value = r.rooms
}

const { busy, act } = useAction(load)

async function add(kind: Kind) {
  const form = forms[kind]
  const ok = await act('POST', `/admin/${kind}`, { ...form }, `${form.name} angelegt`)
  if (ok) Object.assign(form, { id: '', name: '' })
}

function rename(kind: Kind, item: Desk | Room, e: Event) {
  const name = (e.target as HTMLInputElement).value.trim()
  if (name && name !== item.name) act('PATCH', `/admin/${kind}/${item.id}`, { name }, 'Name gespeichert')
}

function remove(kind: Kind, item: Desk | Room) {
  if (!confirm(`${item.name} wirklich löschen? Alle Buchungen dafür werden ebenfalls gelöscht.`)) return
  act('DELETE', `/admin/${kind}/${item.id}`, undefined, `${item.name} gelöscht`)
}

onMounted(load)
</script>

<template>
  <div class="page-grid page-grid--even">
    <section v-for="kind in KINDS" :key="kind" class="card stack" :aria-labelledby="`adm-${kind}`">
      <div class="panel__head">
        <h2 :id="`adm-${kind}`" class="section-title">
          <AppIcon :name="kind === 'desks' ? 'desk' : 'room'" />
          {{ kind === 'desks' ? 'Arbeitsplätze' : 'Räume' }}
        </h2>
        <span class="badge badge--neutral">{{ items(kind).length }}</span>
      </div>

      <ul class="admin-list">
        <li v-for="item in items(kind)" :key="item.id">
          <code class="admin-list__id">{{ item.id }}</code>
          <input
            class="input--inline"
            :value="item.name"
            :aria-label="`Name von ${item.id}`"
            :disabled="busy"
            @change="rename(kind, item, $event)"
          />
          <span
            class="admin-list__state"
            :class="{ 'admin-list__state--off': !placed(item) }"
            :title="placed(item) ? 'Im Grundriss platziert' : 'Noch nicht im Grundriss'"
          >
            {{ placed(item) ? 'im Grundriss' : 'nicht platziert' }}
          </span>
          <button
            class="btn btn--icon btn--sm btn--danger"
            :disabled="busy"
            :aria-label="`${item.name} löschen`"
            title="Löschen"
            @click="remove(kind, item)"
          >
            <AppIcon name="trash" :size="16" />
          </button>
        </li>
      </ul>

      <form class="inline-form" @submit.prevent="add(kind)">
        <input
          v-model="forms[kind].id"
          class="input--id"
          :placeholder="kind === 'desks' ? 'ID, z. B. P9' : 'ID'"
          aria-label="ID"
          required
        />
        <input
          v-model="forms[kind].name"
          :placeholder="kind === 'desks' ? 'Platz 9' : 'Name'"
          aria-label="Name"
          required
        />
        <button class="btn btn--secondary" :disabled="busy">
          <AppIcon name="plus" :size="16" />Anlegen
        </button>
      </form>
      <p class="hint">
        Neue {{ kind === 'desks' ? 'Plätze' : 'Räume' }} platzierst du unter
        <a :href="href('admin', 'grundriss')">Grundriss</a>.
      </p>
    </section>
  </div>
</template>
