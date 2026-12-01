<script setup lang="ts">
// Verwaltung → Mitglieder
import { onMounted, reactive, ref } from 'vue'
import { tryApi } from '../lib/api'
import { useAction } from '../lib/useAction'
import type { Member } from '../types'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ member: Member }>()

interface AdminMember {
  email: string
  display_name: string
  is_admin: boolean
  has_password: boolean
  upcoming: number
}

const members = ref<AdminMember[] | null>(null)
const newMember = reactive({ email: '', displayName: '', isAdmin: false })

async function load() {
  const m = await tryApi<AdminMember[]>('GET', '/admin/members')
  if (m) members.value = m
}

const { busy, act } = useAction(load)
const path = (m: AdminMember) => `/admin/members/${encodeURIComponent(m.email)}`

async function addMember() {
  const ok = await act('POST', '/admin/members', { ...newMember }, `${newMember.displayName} freigeschaltet`)
  if (ok) Object.assign(newMember, { email: '', displayName: '', isAdmin: false })
}

function rename(m: AdminMember, e: Event) {
  const name = (e.target as HTMLInputElement).value.trim()
  if (name && name !== m.display_name) act('PATCH', path(m), { displayName: name }, 'Name gespeichert')
}

function toggleAdmin(m: AdminMember, e: Event) {
  const isAdmin = (e.target as HTMLInputElement).checked
  act('PATCH', path(m), { isAdmin }, `${m.display_name} ist ${isAdmin ? 'jetzt' : 'nicht mehr'} Admin`)
}

function resetPassword(m: AdminMember) {
  if (!confirm(`Passwort von ${m.display_name} zurücksetzen? Die Person wird überall abgemeldet und meldet sich danach per Code an.`)) return
  act('PATCH', path(m), { removePassword: true }, `Passwort von ${m.display_name} zurückgesetzt`)
}

function remove(m: AdminMember) {
  const extra = m.upcoming ? ` Dabei werden auch ${m.upcoming} kommende Buchung(en) gelöscht.` : ''
  if (!confirm(`${m.display_name} wirklich entfernen?${extra}`)) return
  act('DELETE', path(m), undefined, `${m.display_name} entfernt`)
}

onMounted(load)
</script>

<template>
  <section class="card stack" aria-labelledby="adm-members">
    <div class="panel__head">
      <h2 id="adm-members" class="section-title"><AppIcon name="users" />Mitglieder</h2>
      <span v-if="members" class="badge badge--neutral">{{ members.length }}</span>
    </div>

    <div class="table-scroll">
      <table class="admin-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">E-Mail</th>
            <th scope="col">Kommende Plätze</th>
            <th scope="col">Passwort</th>
            <th scope="col">Admin</th>
            <th scope="col"><span class="visually-hidden">Aktionen</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="m in members ?? []" :key="m.email">
            <td class="admin-table__name">
              <input
                class="input--inline"
                :value="m.display_name"
                :aria-label="`Name von ${m.email}`"
                :disabled="busy"
                @change="rename(m, $event)"
              />
            </td>
            <td class="muted admin-table__mail">{{ m.email }}</td>
            <td class="tabular admin-table__count" data-label="Kommende Plätze:">{{ m.upcoming }}</td>
            <td class="admin-table__pw" data-label="Passwort:">
              <template v-if="m.has_password">
                <span>ja</span>
                <button
                  class="btn btn--ghost btn--sm btn--danger admin-table__pwreset"
                  :disabled="busy"
                  :aria-label="`Passwort von ${m.display_name} zurücksetzen`"
                  @click="resetPassword(m)"
                >
                  zurücksetzen
                </button>
              </template>
              <span v-else class="muted">nur Code</span>
            </td>
            <td class="admin-table__admin" data-label="Admin">
              <input
                type="checkbox"
                :checked="m.is_admin"
                :disabled="busy || m.email === props.member.email"
                :aria-label="`${m.display_name} ist Admin`"
                @change="toggleAdmin(m, $event)"
              />
            </td>
            <td class="admin-table__actions">
              <button
                v-if="m.email !== props.member.email"
                class="btn btn--icon btn--sm btn--danger"
                :disabled="busy"
                :aria-label="`${m.display_name} entfernen`"
                title="Entfernen"
                @click="remove(m)"
              >
                <AppIcon name="trash" :size="16" />
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <form class="inline-form" @submit.prevent="addMember">
      <input v-model="newMember.displayName" placeholder="Vorname Nachname" aria-label="Name" required />
      <input
        v-model="newMember.email"
        type="email"
        placeholder="vorname.nachname@firma.de"
        aria-label="E-Mail"
        required
      />
      <label class="checkbox"><input v-model="newMember.isAdmin" type="checkbox" />Admin</label>
      <button class="btn btn--primary" :disabled="busy">
        <AppIcon name="plus" :size="16" />Freischalten
      </button>
    </form>
  </section>
</template>
