// Browser-Tests (npm run test:e2e). Startet ResDesk mit eigener Datenbank, siehe test/e2e/server.ts.
import { defineConfig, devices } from '@playwright/test'
import { E2E_PORT, E2E_URL } from './test/e2e/env.ts'

export default defineConfig({
  testDir: 'test/e2e',
  testMatch: '*.spec.ts',
  fullyParallel: false,
  workers: 1, // eine gemeinsame Datenbank
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: E2E_URL,
    locale: 'de-DE',
    timezoneId: 'Europe/Berlin',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite build && node test/e2e/server.ts',
    url: `${E2E_URL}/api/auth/me`,
    // /api/auth/me antwortet ohne Anmeldung mit 401 – das genügt als „Server läuft“
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
    timeout: 120_000,
    env: { TZ: 'Europe/Berlin', PORT: String(E2E_PORT) },
  },
})
