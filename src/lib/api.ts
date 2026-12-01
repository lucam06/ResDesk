import { showToast } from './toast'

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Ruft die ResDesk-API auf. Fehler kommen als ApiError mit verständlicher Meldung zurück. */
export async function api<T = unknown>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Fehler ${res.status}`)
  return data as T
}

let unauthorizedHandler = () => {}

/** Wird aufgerufen, wenn die Sitzung abgelaufen ist (HTTP 401; hinter dem Proxy als 440, siehe Caddyfile). */
export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler
}

/** Fehler einheitlich behandeln: abgelaufene Sitzung → Login, sonst Meldung anzeigen. */
export function handleApiError(err: unknown) {
  if (err instanceof ApiError && (err.status === 401 || err.status === 440)) unauthorizedHandler()
  else showToast(err instanceof ApiError ? err.message : 'Server nicht erreichbar.', 'error')
}

/** Wie api(), zeigt Fehler aber als Meldung an und liefert dann undefined. */
export async function tryApi<T = unknown>(
  method: Method,
  path: string,
  body?: unknown,
): Promise<T | undefined> {
  try {
    return await api<T>(method, path, body)
  } catch (err) {
    handleApiError(err)
    return undefined
  }
}
