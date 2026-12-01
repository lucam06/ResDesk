import { request } from '@playwright/test'
import { clearBookings, expect, pageAs, test, workday } from './fixtures.ts'
import { E2E_URL } from './env.ts'

test.beforeEach(clearBookings)

test('Kalender-Abo erstellen und abrufen', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await page.request.post('/api/desk-bookings', {
    data: { deskId: 'P6', day: workday(1) },
    headers: { Origin: E2E_URL },
  })

  await page.goto('/#/einstellungen')
  await page.getByRole('button', { name: 'Abo-Adresse erstellen' }).click()
  const url = await page.getByLabel('Deine persönliche Abo-Adresse').inputValue()
  expect(url).toMatch(/\/api\/calendar\/[\w-]{30,}\.ics$/)
  await expect(page.getByRole('link', { name: 'In Kalender-App öffnen' })).toHaveAttribute('href', /^webcal:/)

  // Die Adresse funktioniert ohne Anmeldung (wie in einer Kalender-App)
  const anonymous = await request.newContext()
  const feed = await anonymous.get(url)
  expect(feed.status()).toBe(200)
  expect(await feed.text()).toContain('SUMMARY:ResDesk: Platz 6')

  // Neu erzeugen macht die alte Adresse ungültig
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Neue Adresse erzeugen' }).click()
  await expect(page.getByLabel('Deine persönliche Abo-Adresse')).not.toHaveValue(url)
  expect((await anonymous.get(url)).status()).toBe(404)
  await anonymous.dispose()
})
