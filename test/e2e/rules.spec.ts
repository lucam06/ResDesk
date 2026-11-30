import { holidaysBetween } from '../../server/holidays.ts'
import { clearBookings, expect, openDay, pageAs, sql, test, todayBerlin, workday } from './fixtures.ts'

test.beforeEach(async () => {
  await clearBookings()
  await sql`delete from settings where key = 'rules'`
})
test.afterAll(async () => {
  await sql`delete from settings where key = 'rules'`
})

test('Admin stellt Regeln ein, die Buchungsseite hält sie ein', async ({ browser }) => {
  const admin = await pageAs(browser, 'chef@example.com', 'Chefin', { admin: true })
  await admin.goto('/#/admin/regeln')
  await admin.getByLabel('Wie weit im Voraus darf gebucht werden?').selectOption('7')
  await admin.getByLabel('Höchstens am Stück').selectOption('60')
  await admin.getByLabel('Gesetzliche Feiertage sperren für').selectOption({ label: 'Bayern' })
  await admin.getByRole('button', { name: 'Regeln speichern' }).click()
  await expect(admin.locator('.toast')).toContainText('Regeln gespeichert')

  const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')

  // Zu weit im Voraus: Hinweis, keine Buchen-Kacheln
  await openDay(anna, workday(10))
  await expect(anna.locator('.notice')).toContainText('höchstens 7 Tage im Voraus')
  await expect(anna.locator('.fp-desk--action')).toHaveCount(0)

  // Raum: Auswahl über 60 Minuten wird nicht zugelassen
  await openDay(anna, workday(1))
  await anna.locator('.tslot[tabindex="0"]').focus()
  await anna.keyboard.press('Enter')
  for (let i = 0; i < 6; i++) await anna.keyboard.press('Shift+ArrowDown')
  await expect(anna.locator('.selection-bar strong')).toHaveText(/–/)
  const label = await anna.locator('.selection-bar strong').textContent()
  const [from, to] = label!.split('–').map((t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3)))
  expect(to - from).toBe(60) // per Tastatur endet die Auswahl bei der Höchstdauer
})

test('Feiertage sind in der Wochenleiste markiert und gesperrt', async ({ browser }) => {
  await sql`insert into settings (key, value) values ('rules', ${sql.json({ maxDaysAhead: null, maxRoomMinutes: null, holidayState: 'BY' })})`
  const holiday = holidaysBetween(workday(1), workday(120), 'BY').find(
    (h) => ![0, 6].includes(new Date(`${h.day}T12:00:00Z`).getUTCDay()),
  )
  test.skip(!holiday, 'Kein Feiertag an einem Werktag in den nächsten Monaten')

  const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await openDay(anna, holiday!.day)
  await expect(anna.locator('.notice')).toContainText(`${holiday!.name} ist ein Feiertag`)
  await expect(anna.locator('.daystrip__day[aria-current="date"] .daystrip__tag')).toHaveText('Feiertag')
  await expect(anna.locator('.fp-desk--action')).toHaveCount(0)
  expect(todayBerlin() < holiday!.day).toBe(true)
})
