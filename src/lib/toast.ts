// Kurze Meldungen unten im Bild („Platz 3 gebucht“, Fehler, Rückgängig).
import { reactive } from 'vue'

export type ToastKind = 'success' | 'error' | 'info'

export interface Toast {
  id: number
  kind: ToastKind
  text: string
  action?: { label: string; run: () => void }
  /** Meldungen derselben Gruppe ersetzen sich (z. B. veraltetes „Rückgängig“) */
  group?: string
}

export const toasts = reactive<Toast[]>([])
let nextId = 1

export function showToast(
  text: string,
  kind: ToastKind = 'success',
  action?: Toast['action'],
  group?: string,
) {
  if (group) {
    for (const t of toasts.filter((x) => x.group === group)) dismissToast(t.id)
  }
  // Dieselbe Meldung nicht doppelt zeigen (z. B. zwei fehlgeschlagene Anfragen gleichzeitig).
  if (toasts.some((t) => t.text === text)) return
  const id = nextId++
  toasts.push({ id, kind, text, action, group })
  if (toasts.length > 3) toasts.shift()
  setTimeout(() => dismissToast(id), action ? 8000 : kind === 'error' ? 6000 : 4000)
}

export function dismissToast(id: number) {
  const index = toasts.findIndex((t) => t.id === id)
  if (index >= 0) toasts.splice(index, 1)
}
