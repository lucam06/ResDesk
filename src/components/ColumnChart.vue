<script setup lang="ts">
// Säulendiagramm für Anteile (0–100 %): eine Reihe, ein Farbton, Hover/Fokus mit Tooltip.
// Beschriftet werden nur der höchste Wert und optional der letzte; alle Werte stehen im Tooltip
// und in der Tabellenansicht der Seite.
import { computed, ref } from 'vue'

interface Column {
  key: string
  /** Achsenbeschriftung, z. B. "Mo" oder "49" */
  label: string
  /** Name im Tooltip und für Screenreader (sonst label), z. B. "KW 49" */
  name?: string
  /** Anteil 0–1, null = keine Daten (z. B. keine Arbeitstage) */
  value: number | null
  /** Zusatz im Tooltip, z. B. "4 Arbeitstage" */
  detail?: string
}

const props = defineProps<{ columns: Column[]; title: string; labelLast?: boolean }>()

const pct = (v: number) => `${Math.round(v * 100)} %`
const max = computed(() => Math.max(0, ...props.columns.map((c) => c.value ?? 0)))
const maxKey = computed(() => props.columns.find((c) => c.value === max.value && max.value > 0)?.key)
const lastKey = computed(() => props.columns.at(-1)?.key)
const showLabel = (c: Column) =>
  c.value !== null && (c.key === maxKey.value || (props.labelLast && c.key === lastKey.value))

const active = ref<string | null>(null)
const activeIndex = computed(() => props.columns.findIndex((c) => c.key === active.value))
const activeColumn = computed(() => props.columns[activeIndex.value] ?? null)

/** Tooltip über der aktiven Säule; am Rand nach innen ausgerichtet, damit er nicht übersteht */
const tipStyle = computed(() => {
  const n = props.columns.length
  const i = activeIndex.value
  const left = `${((i + 0.5) / n) * 100}%`
  const shift = i === 0 ? '-12px' : i === n - 1 ? 'calc(-100% + 12px)' : '-50%'
  return { left, transform: `translateX(${shift})` }
})
</script>

<template>
  <figure class="colchart" :aria-label="title">
    <div class="colchart__plot">
      <!-- Hilfslinien bei 0/25/50/75/100 % -->
      <div class="colchart__grid" aria-hidden="true">
        <span v-for="g in [100, 75, 50, 25, 0]" :key="g" :style="{ bottom: `${g}%` }">
          <em>{{ g }} %</em>
        </span>
      </div>

      <div class="colchart__bands">
        <div
          v-for="c in columns"
          :key="c.key"
          class="colchart__band"
          :class="{ 'colchart__band--active': active === c.key }"
          tabindex="0"
          role="img"
          :aria-label="`${c.name ?? c.label}: ${c.value === null ? 'keine Daten' : pct(c.value)}${c.detail ? `, ${c.detail}` : ''}`"
          @pointerenter="active = c.key"
          @pointerleave="active = null"
          @focus="active = c.key"
          @blur="active = null"
        >
          <span
            v-if="c.value !== null"
            class="colchart__bar"
            :style="{ height: `${Math.max(c.value * 100, c.value > 0 ? 1.5 : 0)}%` }"
          >
            <span v-if="showLabel(c) && active !== c.key" class="colchart__value">{{ pct(c.value) }}</span>
          </span>
          <span v-else class="colchart__none" aria-hidden="true">–</span>
        </div>
      </div>

      <div v-if="activeColumn" class="colchart__tip" :style="tipStyle" role="status">
        <strong>{{ activeColumn.value === null ? 'keine Daten' : pct(activeColumn.value) }}</strong>
        <span>{{ activeColumn.name ?? activeColumn.label }}<template v-if="activeColumn.detail"> · {{ activeColumn.detail }}</template></span>
      </div>
    </div>

    <div class="colchart__axis" aria-hidden="true">
      <span v-for="c in columns" :key="c.key">{{ c.label }}</span>
    </div>
  </figure>
</template>
