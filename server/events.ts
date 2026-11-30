// Live-Aktualisierung: offene Seiten erfahren per Server-Sent Events, wenn sich etwas ändert.
// Die Ereignisse enthalten nur, *was* sich geändert hat (Tage, Art) – die Daten selbst lädt die
// Seite danach wie gewohnt über die API (mit den üblichen Berechtigungen).
import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { requireAuth, type AuthEnv } from './auth.ts'

export interface Change {
  /** desks/rooms: Buchungen an `days`; resources: Plätze, Räume, Grundriss oder Regeln */
  kind: 'desks' | 'rooms' | 'resources'
  days?: string[]
}

type Listener = (change: Change) => void
const listeners = new Set<Listener>()

/** Änderung an alle verbundenen Seiten melden */
export function publish(change: Change) {
  for (const listener of listeners) listener(change)
}

/** Anzahl offener Verbindungen (für Tests) */
export const listenerCount = () => listeners.size

const PING_SECONDS = 25 // hält die Verbindung über Proxys hinweg offen

export const events = new Hono<AuthEnv>()

events.get('/events', requireAuth, (c) => {
  c.header('X-Accel-Buffering', 'no') // Nginx & Co.: nicht puffern
  return streamSSE(c, async (stream) => {
    const send: Listener = (change) => {
      stream.writeSSE({ event: 'change', data: JSON.stringify(change) }).catch(() => {})
    }
    listeners.add(send)
    stream.onAbort(() => {
      listeners.delete(send)
    })
    await stream.writeSSE({ event: 'ready', data: '' })
    while (!stream.aborted) {
      await stream.sleep(PING_SECONDS * 1000)
      if (!stream.aborted) await stream.writeSSE({ event: 'ping', data: '' }).catch(() => {})
    }
    listeners.delete(send)
  })
})
