// Minimales Routing über den URL-Hash (#/woche, #/admin/grundriss …) – genügt für die paar Seiten.
import { ref } from 'vue'

export type View = 'buchen' | 'meine' | 'woche' | 'einstellungen' | 'admin'
const VIEWS: View[] = ['buchen', 'meine', 'woche', 'einstellungen', 'admin']

/** Unterseiten der Verwaltung */
export type AdminSection = 'mitglieder' | 'plaetze' | 'grundriss' | 'regeln' | 'auslastung'
const ADMIN_SECTIONS: AdminSection[] = ['mitglieder', 'plaetze', 'grundriss', 'regeln', 'auslastung']

function parse() {
  const [name, sub] = location.hash.replace(/^#\/?/, '').split('/')
  const v = VIEWS.includes(name as View) ? (name as View) : 'buchen'
  const section = ADMIN_SECTIONS.includes(sub as AdminSection) ? (sub as AdminSection) : 'mitglieder'
  return { v, section }
}

export const view = ref<View>(parse().v)
export const adminSection = ref<AdminSection>(parse().section)

/** Wird vor einem Seitenwechsel gefragt; false = Wechsel abbrechen (z. B. ungespeicherte Änderungen). */
let leaveGuard: (() => boolean) | null = null
export function setLeaveGuard(guard: (() => boolean) | null) {
  leaveGuard = guard
}

let current = location.hash
window.addEventListener('hashchange', () => {
  if (leaveGuard && !leaveGuard()) {
    history.replaceState(null, '', current) // zurück auf die alte Adresse
    return
  }
  current = location.hash
  const { v, section } = parse()
  const pageChanged = v !== view.value
  view.value = v
  adminSection.value = section
  if (pageChanged) window.scrollTo({ top: 0 })
})

export const href = (v: View, sub?: string) =>
  v === 'buchen' ? '#/' : sub ? `#/${v}/${sub}` : `#/${v}`

export function navigate(v: View) {
  location.hash = href(v)
}
