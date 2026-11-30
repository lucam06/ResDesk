import { clearBookings, expect, openDay, pageAs, sql, test, workday } from './fixtures.ts'

test.beforeEach(clearBookings)
test.afterEach(async () => {
  await sql`update desks set equipment = '{}'`
})

test('Ausstattung pflegen und im Grundriss filtern', async ({ browser }) => {
  const admin = await pageAs(browser, 'chef@example.com', 'Chefin', { admin: true })
  await admin.goto('/#/admin/plaetze')
  const input = admin.getByLabel('Ausstattung zu Platz 4 hinzufügen')
  await input.fill('Stehtisch')
  await input.press('Enter')
  await expect(admin.locator('.toast')).toContainText('Ausstattung von Platz 4 gespeichert')
  await expect(admin.locator('.equipment-tag', { hasText: 'Stehtisch' })).toBeVisible()

  const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await openDay(anna, workday(1))
  await expect(anna.locator('.fp-seat', { hasText: 'Platz 4' }).locator('.fp-desk__equip')).toHaveText('Stehtisch')

  await anna.locator('.equip-filter').getByRole('button', { name: 'Stehtisch' }).click()
  await expect(anna.locator('.equip-filter__result')).toContainText('1 passender Platz')
  await expect(anna.locator('.fp-seat--dim')).toHaveCount(7)
  await expect(anna.locator('.fp-seat', { hasText: 'Platz 4' })).not.toHaveClass(/fp-seat--dim/)

  // Der Filter bleibt beim Neuladen erhalten
  await anna.reload()
  await expect(anna.locator('.fp-seat--dim')).toHaveCount(7)
  await anna.locator('.equip-filter').getByRole('button', { name: 'Zurücksetzen' }).click()
  await expect(anna.locator('.fp-seat--dim')).toHaveCount(0)
})
