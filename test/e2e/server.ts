// Startet ResDesk für die Browser-Tests: eigene Datenbank "resdesk_e2e", frisch migriert,
// fertig gebaute App aus dist/ (vorher `vite build`). Wird von playwright.config.ts gestartet.
import postgres from 'postgres'
import { E2E_DATABASE_URL, E2E_PORT, SERVER_DATABASE_URL } from './env.ts'

const server = postgres(SERVER_DATABASE_URL, { onnotice: () => {} })
await server.unsafe('drop database if exists resdesk_e2e with (force)')
await server.unsafe('create database resdesk_e2e')
await server.end()

process.env.DATABASE_URL = E2E_DATABASE_URL
process.env.NODE_ENV = 'production' // liefert dist/ aus
process.env.COOKIE_SECURE = 'false' // http://localhost
process.env.PORT = String(E2E_PORT)
delete process.env.SMTP_HOST

await import('../../server/index.ts')
