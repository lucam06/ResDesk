// Schutzmaßnahmen auf HTTP-Ebene: Herkunftsprüfung, Begrenzung pro Absender, Sicherheits-Header
import { getConnInfo } from '@hono/node-server/conninfo'
import type { Context, MiddlewareHandler } from 'hono'
import { config } from './config.ts'

/** Adresse des Clients (hinter einem Reverse Proxy aus X-Forwarded-For, falls vertraut) */
export function clientIp(c: Context): string {
  if (config.trustProxy) {
    // Der letzte Eintrag stammt vom eigenen Proxy; davor stehende könnte der Client vorgeben.
    const forwarded = c.req.header('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean)
    if (forwarded?.length) return forwarded[forwarded.length - 1]
  }
  try {
    return getConnInfo(c).remote.address ?? 'unbekannt'
  } catch {
    return 'unbekannt' // z. B. in Tests ohne echte Verbindung
  }
}

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

/**
 * Schreibende Anfragen nur von der eigenen Seite (zusätzlich zu SameSite-Cookies):
 * Browser senden Origin bzw. Sec-Fetch-Site mit; passt die Herkunft nicht, wird abgelehnt.
 */
export const sameOrigin: MiddlewareHandler = async (c, next) => {
  if (UNSAFE.has(c.req.method)) {
    if (c.req.header('sec-fetch-site') === 'cross-site') {
      return c.json({ error: 'Anfrage von fremder Seite abgelehnt.' }, 403)
    }
    const origin = c.req.header('origin')
    if (origin) {
      const host = (config.trustProxy && c.req.header('x-forwarded-host')) || c.req.header('host')
      let originHost = ''
      try {
        originHost = new URL(origin).host
      } catch {
        // ungültiger Origin → abgelehnt
      }
      if (!host || originHost !== host) {
        return c.json({ error: 'Anfrage von fremder Seite abgelehnt.' }, 403)
      }
    }
  }
  await next()
}

/**
 * Einfache Begrenzung pro Absender und Zeitfenster (im Speicher – reicht für eine Instanz).
 * Gegen massenhaftes Anfordern von Codes und Durchprobieren von Passwörtern/Codes.
 */
export function rateLimit(name: string, max: number, windowMinutes: number): MiddlewareHandler {
  const windowMs = windowMinutes * 60_000
  const hits = new Map<string, { count: number; resetAt: number }>()

  return async (c, next) => {
    const now = Date.now()
    // Gelegentlich abgelaufene Einträge entfernen, damit die Map nicht wächst
    if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k)

    const key = clientIp(c)
    const entry = hits.get(key)
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs })
    } else if (++entry.count > max) {
      const minutes = Math.ceil((entry.resetAt - now) / 60_000)
      c.header('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)))
      console.warn(`Begrenzung „${name}“ greift für ${key}`)
      return c.json(
        { error: `Zu viele Versuche. Bitte in ${minutes} Minute${minutes === 1 ? '' : 'n'} erneut versuchen.` },
        429,
      )
    }
    await next()
  }
}

/**
 * Zähler pro frei wählbarem Schlüssel (z. B. E-Mail-Adresse) und Zeitfenster, im Speicher.
 * `hit` liefert false, sobald der Schlüssel das Limit überschritten hat.
 */
export function keyLimiter(max: number, windowMinutes: number) {
  const windowMs = windowMinutes * 60_000
  const hits = new Map<string, { count: number; resetAt: number }>()
  return {
    hit(key: string): boolean {
      const now = Date.now()
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k)
      const entry = hits.get(key)
      if (!entry || entry.resetAt <= now) {
        hits.set(key, { count: 1, resetAt: now + windowMs })
        return true
      }
      return ++entry.count <= max
    },
    reset: () => hits.clear(),
  }
}

/** Content-Security-Policy für die ausgelieferte App (nur eigene Skripte, keine fremden Quellen) */
export const CONTENT_SECURITY_POLICY = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'"],
  // Vue setzt Inline-Styles (z. B. Positionen im Grundriss)
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", 'data:'],
  connectSrc: ["'self'"],
  fontSrc: ["'self'"],
  objectSrc: ["'none'"],
  baseUri: ["'self'"],
  formAction: ["'self'"],
  frameAncestors: ["'none'"],
}
