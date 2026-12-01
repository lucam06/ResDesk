<script setup lang="ts">
// Verwaltung → Grundriss: Plätze und Räume im Raster anordnen.
// Bedienung: Element anklicken, dann ein freies Feld anklicken – oder mit der Maus ziehen.
// Tastatur: Element fokussieren, mit Pfeiltasten verschieben, Esc hebt die Auswahl auf.
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { tryApi } from '../lib/api'
import { setLeaveGuard } from '../lib/router'
import { showToast } from '../lib/toast'
import type { ChairSide, Desk, Resources, Room } from '../types'
import AppIcon from './AppIcon.vue'

const MAX_COLS = 12
const MAX_ROWS = 30
const CHAIRS: { side: ChairSide; label: string }[] = [
  { side: 'top', label: 'Oben' },
  { side: 'bottom', label: 'Unten' },
  { side: 'left', label: 'Links' },
  { side: 'right', label: 'Rechts' },
]

interface Item {
  kind: 'desk' | 'room'
  id: string
  name: string
  col: number | null
  row: number | null
  span: number // Zeilen (Plätze immer 1)
  chair: ChairSide
}

const loaded = ref(false)
const busy = ref(false)
const cols = ref(3)
const rows = ref(5)
const items = ref<Item[]>([])
const saved = ref('') // Stand beim Laden/Speichern, für „ungespeichert“

const selectedKey = ref<string | null>(null)
const key = (it: Pick<Item, 'kind' | 'id'>) => `${it.kind}:${it.id}`
const selected = computed(() => items.value.find((it) => key(it) === selectedKey.value) ?? null)

const snapshot = () => JSON.stringify({ cols: cols.value, rows: rows.value, items: items.value })
const dirty = computed(() => loaded.value && snapshot() !== saved.value)

function fromServer(r: Resources) {
  cols.value = r.layout.cols
  rows.value = r.layout.rows
  items.value = [
    ...r.desks.map((d: Desk): Item => ({
      kind: 'desk',
      id: d.id,
      name: d.name,
      col: d.plan_col,
      row: d.plan_row,
      span: 1,
      chair: d.chair,
    })),
    ...r.rooms.map((rm: Room): Item => ({
      kind: 'room',
      id: rm.id,
      name: rm.name,
      col: rm.plan_col,
      row: rm.plan_row,
      span: rm.plan_span,
      chair: 'top',
    })),
  ]
  saved.value = snapshot()
  loaded.value = true
}

async function load() {
  const r = await tryApi<Resources>('GET', '/resources')
  if (r) fromServer(r)
}

// ---- Belegung des Rasters ----
const placed = computed(() => items.value.filter((it) => it.col !== null && it.row !== null))
const unplaced = computed(() => items.value.filter((it) => it.col === null || it.row === null))

/** "Spalte/Zeile" → Element */
const occupancy = computed(() => {
  const map = new Map<string, Item>()
  for (const it of placed.value) {
    for (let r = it.row!; r < it.row! + it.span; r++) map.set(`${it.col}/${r}`, it)
  }
  return map
})

function fits(it: Item, col: number, row: number, span = it.span) {
  if (col < 1 || row < 1 || col > cols.value || row + span - 1 > rows.value) return false
  for (let r = row; r < row + span; r++) {
    const other = occupancy.value.get(`${col}/${r}`)
    if (other && other !== it) return false
  }
  return true
}

/** Zwei Plätze tauschen, wenn ein Platz auf einen anderen gezogen wird */
function swapTarget(it: Item, col: number, row: number) {
  const other = occupancy.value.get(`${col}/${row}`)
  return it.kind === 'desk' && other && other !== it && other.kind === 'desk' ? other : null
}

const canDrop = (col: number, row: number) =>
  !!selected.value && (fits(selected.value, col, row) || !!swapTarget(selected.value, col, row))

/** Ansage für Screenreader nach jeder Änderung (sichtbare Nutzer sehen sie ohnehin) */
const announcement = ref('')

function placeAt(col: number, row: number) {
  const it = selected.value
  if (!it) return
  const other = swapTarget(it, col, row)
  if (other) {
    ;[other.col, other.row] = [it.col, it.row]
    ;[it.col, it.row] = [col, row]
    announcement.value = `${it.name} mit ${other.name} getauscht: jetzt Spalte ${col}, Zeile ${row}.`
    return
  }
  if (!fits(it, col, row)) {
    showToast('Dort ist nicht genug Platz frei.', 'info')
    return
  }
  it.col = col
  it.row = row
  announcement.value = `${it.name}: Spalte ${col}, Zeile ${row}.`
}

function select(it: Item) {
  selectedKey.value = selectedKey.value === key(it) ? null : key(it)
}

function setChair(side: ChairSide) {
  if (selected.value) selected.value.chair = side
}

function unplace() {
  if (!selected.value) return
  selected.value.col = null
  selected.value.row = null
  announcement.value = `${selected.value.name} aus dem Grundriss entfernt.`
}

function setSpan(delta: number) {
  const it = selected.value
  if (!it || it.kind !== 'room') return
  const span = it.span + delta
  if (span < 1 || span > 6) return
  if (it.col !== null && !fits(it, it.col, it.row!, span)) {
    showToast('Darunter ist nicht genug Platz frei.', 'info')
    return
  }
  it.span = span
}

// ---- Rastergröße ----
const minCols = computed(() => Math.max(1, ...placed.value.map((it) => it.col!)))
const minRows = computed(() => Math.max(1, ...placed.value.map((it) => it.row! + it.span - 1)))

// ---- Maus: Ziehen & Ablegen ----
function onDragStart(e: DragEvent, it: Item) {
  selectedKey.value = key(it)
  e.dataTransfer?.setData('text/plain', key(it))
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
}

function onDragOver(e: DragEvent, col: number, row: number) {
  if (canDrop(col, row)) e.preventDefault()
}

// ---- Tastatur ----
const itemEls = new Map<string, HTMLElement>()

async function onItemKey(e: KeyboardEvent, it: Item) {
  const moves: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
  }
  if (e.key === 'Escape') {
    selectedKey.value = null
    return
  }
  const m = moves[e.key]
  if (!m || it.col === null) return
  e.preventDefault()
  selectedKey.value = key(it)
  placeAt(it.col + m[0], it.row! + m[1])
  await nextTick()
  itemEls.get(key(it))?.focus()
}

// ---- Speichern / Verwerfen ----
async function save() {
  busy.value = true
  const ok = await tryApi('PUT', '/admin/layout', {
    cols: cols.value,
    rows: rows.value,
    desks: items.value
      .filter((it) => it.kind === 'desk')
      .map((it) => ({ id: it.id, col: it.col, row: it.row, chair: it.chair })),
    rooms: items.value
      .filter((it) => it.kind === 'room')
      .map((it) => ({ id: it.id, col: it.col, row: it.row, span: it.span })),
  })
  busy.value = false
  if (!ok) return
  saved.value = snapshot()
  showToast('Grundriss gespeichert')
}

async function discard() {
  selectedKey.value = null
  await load()
}

const cells = computed(() => {
  const list: { col: number; row: number }[] = []
  for (let row = 1; row <= rows.value; row++) {
    for (let col = 1; col <= cols.value; col++) list.push({ col, row })
  }
  return list
})

// Ungespeicherte Änderungen nicht versehentlich verlieren
const confirmLeave = () => !dirty.value || confirm('Ungespeicherte Änderungen am Grundriss verwerfen?')
function onBeforeUnload(e: BeforeUnloadEvent) {
  if (dirty.value) e.preventDefault()
}

onMounted(() => {
  load()
  setLeaveGuard(confirmLeave)
  window.addEventListener('beforeunload', onBeforeUnload)
})
onUnmounted(() => {
  setLeaveGuard(null)
  window.removeEventListener('beforeunload', onBeforeUnload)
})
</script>

<template>
  <div v-if="!loaded" class="skeleton skeleton--plan" />

  <div v-else class="editor">
    <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
    <!-- Werkzeugleiste -->
    <div class="card editor__toolbar">
      <div class="editor__size">
        <span class="editor__sizelabel">Spalten</span>
        <button class="btn btn--icon btn--sm" aria-label="Spalte entfernen" :disabled="cols <= minCols" @click="cols--">
          <AppIcon name="minus" :size="16" />
        </button>
        <strong class="tabular" aria-live="polite">{{ cols }}</strong>
        <button class="btn btn--icon btn--sm" aria-label="Spalte hinzufügen" :disabled="cols >= MAX_COLS" @click="cols++">
          <AppIcon name="plus" :size="16" />
        </button>
      </div>
      <div class="editor__size">
        <span class="editor__sizelabel">Zeilen</span>
        <button class="btn btn--icon btn--sm" aria-label="Zeile entfernen" :disabled="rows <= minRows" @click="rows--">
          <AppIcon name="minus" :size="16" />
        </button>
        <strong class="tabular" aria-live="polite">{{ rows }}</strong>
        <button class="btn btn--icon btn--sm" aria-label="Zeile hinzufügen" :disabled="rows >= MAX_ROWS" @click="rows++">
          <AppIcon name="plus" :size="16" />
        </button>
      </div>

      <span v-if="dirty" class="badge badge--warning">Ungespeichert</span>
      <span class="editor__spacer" />
      <button class="btn btn--secondary" :disabled="!dirty || busy" @click="discard">Verwerfen</button>
      <button class="btn btn--primary" :disabled="!dirty || busy" @click="save">
        <AppIcon name="check" :size="16" />Speichern
      </button>
    </div>

    <div class="editor__body">
      <!-- Raster -->
      <div class="card editor__canvas">
        <div class="floorplan-scroll">
          <div
            class="editor__grid"
            :style="{
              gridTemplateColumns: `repeat(${cols}, minmax(84px, 1fr))`,
              gridTemplateRows: `repeat(${rows}, 76px)`,
            }"
            @keydown.esc="selectedKey = null"
          >
            <button
              v-for="c in cells"
              :key="`${c.col}/${c.row}`"
              class="editor__cell"
              :class="{ 'editor__cell--target': canDrop(c.col, c.row) }"
              :style="{ gridColumn: c.col, gridRow: c.row }"
              :tabindex="selected ? 0 : -1"
              :aria-label="`Spalte ${c.col}, Zeile ${c.row}${selected ? `: ${selected.name} hierhin` : ''}`"
              @click="placeAt(c.col, c.row)"
              @dragover="onDragOver($event, c.col, c.row)"
              @drop.prevent="placeAt(c.col, c.row)"
            />

            <button
              v-for="it in placed"
              :key="key(it)"
              :ref="(el) => el && itemEls.set(key(it), el as HTMLElement)"
              class="editor__item"
              :class="[
                `editor__item--${it.kind}`,
                it.kind === 'desk' ? `editor__item--chair-${it.chair}` : '',
                { 'editor__item--selected': selectedKey === key(it) },
              ]"
              :style="{ gridColumn: it.col!, gridRow: `${it.row} / span ${it.span}` }"
              draggable="true"
              :aria-pressed="selectedKey === key(it)"
              :aria-label="`${it.name}, Spalte ${it.col}, Zeile ${it.row}. Auswählen; Pfeiltasten verschieben`"
              @click="select(it)"
              @dragstart="onDragStart($event, it)"
              @dragover="onDragOver($event, it.col!, it.row!)"
              @drop.prevent="placeAt(it.col!, it.row!)"
              @keydown="onItemKey($event, it)"
            >
              <span v-if="it.kind === 'desk'" class="editor__chair" aria-hidden="true" />
              <AppIcon v-else name="room" :size="18" />
              <span class="editor__name">{{ it.name }}</span>
            </button>
          </div>
        </div>
        <p class="hint">
          Leere Zeilen erscheinen auf der Buchungsseite als schmaler Gang. Plätze, die du aufeinander
          ziehst, tauschen ihre Position.
        </p>
      </div>

      <!-- Seitenleiste -->
      <aside class="editor__side stack">
        <section class="card stack" aria-labelledby="ed-sel">
          <h2 id="ed-sel" class="section-title"><AppIcon name="move" />Auswahl</h2>

          <template v-if="selected">
            <p>
              <strong>{{ selected.name }}</strong>
              <span class="muted">
                · {{ selected.col !== null ? `Spalte ${selected.col}, Zeile ${selected.row}` : 'nicht platziert' }}
              </span>
            </p>
            <p class="hint">
              {{ selected.col !== null ? 'Freies Feld anklicken oder ziehen, um zu verschieben.' : 'Freies Feld im Raster anklicken, um es zu platzieren.' }}
            </p>

            <fieldset v-if="selected.kind === 'desk'" class="field">
              <legend>Stuhl</legend>
              <div class="toggle-group toggle-group--4">
                <button
                  v-for="c in CHAIRS"
                  :key="c.side"
                  type="button"
                  class="toggle"
                  :aria-pressed="selected.chair === c.side"
                  @click="setChair(c.side)"
                >
                  {{ c.label }}
                </button>
              </div>
            </fieldset>

            <div v-else class="field">
              <span class="field__label">Höhe</span>
              <div class="editor__size">
                <button class="btn btn--icon btn--sm" aria-label="Raum niedriger" :disabled="selected.span <= 1" @click="setSpan(-1)">
                  <AppIcon name="minus" :size="16" />
                </button>
                <strong class="tabular">{{ selected.span }} {{ selected.span === 1 ? 'Zeile' : 'Zeilen' }}</strong>
                <button class="btn btn--icon btn--sm" aria-label="Raum höher" :disabled="selected.span >= 6" @click="setSpan(1)">
                  <AppIcon name="plus" :size="16" />
                </button>
              </div>
            </div>

            <div class="editor__selactions">
              <button v-if="selected.col !== null" class="btn btn--ghost btn--sm btn--danger" @click="unplace">
                Aus Grundriss entfernen
              </button>
              <button class="btn btn--ghost btn--sm" @click="selectedKey = null">Fertig</button>
            </div>
          </template>
          <p v-else class="hint">
            Platz oder Raum anklicken, dann ein freies Feld wählen – oder einfach mit der Maus ziehen.
          </p>
        </section>

        <section class="card stack" aria-labelledby="ed-tray">
          <h2 id="ed-tray" class="section-title">
            Nicht platziert
            <span class="badge badge--neutral">{{ unplaced.length }}</span>
          </h2>
          <ul v-if="unplaced.length" class="editor__tray">
            <li v-for="it in unplaced" :key="key(it)">
              <button
                class="editor__chip"
                :class="{ 'editor__chip--selected': selectedKey === key(it) }"
                draggable="true"
                :aria-pressed="selectedKey === key(it)"
                @click="select(it)"
                @dragstart="onDragStart($event, it)"
              >
                <AppIcon :name="it.kind === 'desk' ? 'desk' : 'room'" :size="14" />
                {{ it.name }}
              </button>
            </li>
          </ul>
          <p v-else class="hint">Alle Plätze und Räume sind im Grundriss.</p>
        </section>
      </aside>
    </div>
  </div>
</template>
