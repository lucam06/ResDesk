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

test('Auslastung mit Diagrammen und Tabellenansicht', async ({ browser }) => {
  // Anonyme Nutzungsdaten der letzten Werktage
  for (let i = 1; i <= 10; i++) {
    await sql`insert into usage_desk (day, desk_id) select current_date - ${i}::int, 'P1' where extract(isodow from current_date - ${i}::int) < 6`
  }
  try {
    const admin = await pageAs(browser, 'chef@example.com', 'Chefin', { admin: true })
    await admin.goto('/#/admin/auslastung')
    await expect(admin.locator('.kpi').first()).toContainText('Ø Platzauslastung')
    await expect(admin.locator('.meter', { hasText: 'Platz 1' }).locator('.meter__value')).not.toHaveText('0 %')

    // Tooltip per Tastatur
    await admin.locator('.colchart__band').first().focus()
    await expect(admin.locator('.colchart__tip')).toContainText('Montag')

    await admin.getByRole('button', { name: 'Als Tabelle' }).click()
    await expect(admin.locator('.data-table').first()).toContainText('Montag')
    await admin.locator('.stats-filter').getByRole('button', { name: '4 Wochen' }).click()
    await expect(admin.locator('.stats-filter').getByRole('button', { name: '4 Wochen' })).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await sql`truncate usage_desk`
  }
})
