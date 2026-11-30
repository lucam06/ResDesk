// Live-Aktualisierung: eine gemeinsame Verbindung (Server-Sent Events) für die ganze App.
// Seiten melden sich mit useLiveChanges() an und laden nach, wenn ihre Daten betroffen sind.
import { onMounted, onUnmounted } from 'vue'

interface ServerChange {
  kind: 'desks' | 'rooms' | 'resources'
  days?: string[]
}

/** Gebündelte Änderungen seit dem letzten Aufruf */
export interface LiveChanges {
  kinds: Set<ServerChange['kind']>
  days: Set<string>
  /** Verbindung war unterbrochen – Änderungen könnten fehlen, also alles neu laden */
  resync: boolean
}

type Handler = (changes: ServerChange | 'resync') => void
const handlers = new Set<Handler>()
let source: EventSource | null = null
let connectedBefore = false

function emit(change: ServerChange | 'resync') {
  for (const handler of handlers) handler(change)
}

/** Verbindung öffnen (nach dem Anmelden) */
export function connectLive() {
  if (source || typeof EventSource === 'undefined') return
  source = new EventSource('/api/events')
  source.addEventListener('ready', () => {
    if (connectedBefore) emit('resync') // erneut verbunden: verpasste Änderungen nachholen
    connectedBefore = true
  })
  source.addEventListener('change', (e) => {
    try {
      emit(JSON.parse((e as MessageEvent).data))
    } catch {
      emit('resync')
    }
  })
}

/** Verbindung schließen (beim Abmelden) */
export function disconnectLive() {
  source?.close()
  source = null
  connectedBefore = false
}

/** Auf Änderungen reagieren; kurz aufeinanderfolgende Meldungen werden gebündelt. */
export function useLiveChanges(onChanges: (changes: LiveChanges) => void, delayMs = 250) {
  let pending: LiveChanges | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const handler: Handler = (change) => {
    pending ??= { kinds: new Set(), days: new Set(), resync: false }
    if (change === 'resync') pending.resync = true
    else {
      pending.kinds.add(change.kind)
      for (const d of change.days ?? []) pending.days.add(d)
    }
    clearTimeout(timer)
    timer = setTimeout(() => {
      const changes = pending!
      pending = null
      onChanges(changes)
    }, delayMs)
  }

  onMounted(() => handlers.add(handler))
  onUnmounted(() => {
    handlers.delete(handler)
    clearTimeout(timer)
  })
}
