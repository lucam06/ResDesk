// Gemeinsame Einstellungen für Browser-Tests (Server und Tests)
const base = new URL(process.env.DATABASE_URL ?? 'postgres://resdesk:resdesk@localhost:5432/resdesk')

/** Verbindung zum PostgreSQL-Server (zum Anlegen der Test-Datenbank) */
export const SERVER_DATABASE_URL = base.toString()

const e2e = new URL(base)
e2e.pathname = '/resdesk_e2e'
export const E2E_DATABASE_URL = e2e.toString()

export const E2E_PORT = 4173
export const E2E_URL = `http://localhost:${E2E_PORT}`
