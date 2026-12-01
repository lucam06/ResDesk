import { clearBookings, expect, openDay, pageAs, sql, test, todayBerlin, workday } from './fixtures.ts'

test.beforeEach(clearBookings)

test('Platz im Grundriss buchen und stornieren (mit Rückgängig)', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await openDay(page, workday(1))

  await page.getByRole('button', { name: /^Platz 3 Frei.*Buchen$/  }).click()
  await expect(page.locator('.toast')).toContainText('Platz 3 gebucht')
  await expect(page.locator('.fp-desk--mine')).toContainText('Platz 3')
  await expect(page.locator('.myday')).toContainText('Platz 3')

  await page.locator('.fp-desk--mine').getByRole('button', { name: 'Stornieren' }).click()
  await expect(page.locator('.fp-desk--mine')).toHaveCount(0)
  await page.locator('.toast').getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.locator('.fp-desk--mine')).toContainText('Platz 3')
})

test('Buchungen anderer erscheinen ohne Neuladen', async ({ browser }) => {
  const day = workday(1)
  const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  const ben = await pageAs(browser, 'ben@example.com', 'Ben Muster')
  await openDay(anna, day)
  await openDay(ben, day)

  await ben.getByRole('button', { name: /^Platz 5 Frei.*Buchen$/  }).click()
  await expect(ben.locator('.fp-desk--mine')).toContainText('Platz 5')

  // Anna hat nichts neu geladen – die Änderung kommt per Live-Aktualisierung
  const seat = anna.locator('.fp-seat', { hasText: 'Platz 5' })
  await expect(seat.locator('.fp-desk--booked')).toContainText('Ben', { timeout: 5000 })
  await expect(anna.locator('.panel__head .badge').first()).toContainText('7 von 8 frei')
})

test('Benachrichtigen, wenn ein belegter Platz frei wird', async ({ browser }) => {
  const day = workday(2)
  const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  const ben = await pageAs(browser, 'ben@example.com', 'Ben Muster')
  await openDay(anna, day)
  await anna.getByRole('button', { name: /^Platz 2 Frei.*Buchen$/  }).click()
  await expect(anna.locator('.fp-desk--mine')).toContainText('Platz 2')

  await openDay(ben, day)
  const bell = ben.getByRole('button', { name: 'Platz 2: benachrichtigen, wenn frei' })
  await bell.click()
  await expect(bell).toHaveAttribute('aria-pressed', 'true')
  await expect(ben.locator('.myday__watches')).toContainText('sobald Platz 2 frei wird')

  // Anna storniert → Ben wird benachrichtigt, die (einmalige) Benachrichtigung ist verbraucht
  await anna.locator('.fp-desk--mine').getByRole('button', { name: 'Stornieren' }).click()
  await expect(ben.locator('.myday__watches')).toHaveCount(0, { timeout: 5000 })
  await expect(ben.getByRole('button', { name: /^Platz 2 Frei.*Buchen$/  })).toBeVisible()
})

test('Einchecken, wenn Check-in verlangt wird', async ({ browser }) => {
  const today = todayBerlin()
  test.skip([0, 6].includes(new Date(`${today}T12:00:00Z`).getUTCDay()), 'Am Wochenende gibt es keinen Tag zum Einchecken')
  await sql`insert into settings (key, value) values ('rules', ${sql.json({ checkInRequired: true, checkInUntil: '12:00' })})
            on conflict (key) do update set value = excluded.value`
  try {
    const anna = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
    // Vorab gebucht (nicht heute) → noch nicht eingecheckt
    await sql`insert into desk_bookings (desk_id, day, member_email) values ('P7', ${today}, 'anna@example.com')`
    await openDay(anna, today)
    await expect(anna.locator('.myday')).toContainText('Bis 12:00 Uhr einchecken')
    await anna.locator('.myday').getByRole('button', { name: 'Einchecken' }).click()
    await expect(anna.locator('.myday .checkin-ok')).toContainText('eingecheckt')
    await expect(anna.locator('.myday').getByRole('button', { name: 'Einchecken' })).toHaveCount(0)
  } finally {
    await sql`delete from settings where key = 'rules'`
  }
})

test('Raum per Ziehen buchen', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await openDay(page, workday(1))

  const track = page.locator('.timeline__track')
  const box = (await track.boundingBox())!
  const slot = box.height / 48 // 07:00–19:00 in Viertelstunden
  const y = (i: number) => box.y + slot * i + slot / 2
  await page.mouse.move(box.x + 50, y(12)) // 10:00
  await page.mouse.down()
  await page.mouse.move(box.x + 50, y(15), { steps: 4 }) // bis 11:00
  await page.mouse.up()

  await expect(page.locator('.selection-bar')).toContainText('10:00–11:00')
  await page.locator('.selection-bar').getByRole('button', { name: 'Buchen' }).click()
  await expect(page.locator('.booking--mine')).toContainText('10:00–11:00')
  await expect(page.locator('.myday')).toContainText('Silent Room')
})

test('Raum per Tastatur buchen', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel')
  await openDay(page, workday(2))

  await page.locator('.tslot[tabindex="0"]').focus()
  await page.keyboard.press('Enter') // 07:00 auswählen
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(page.locator('.selection-bar')).toContainText('07:00–07:45')
  await page.keyboard.press('Escape')
  await expect(page.locator('.selection-bar')).toHaveCount(0)
})

test('Auf dem Handy: Reiter für Plätze und Raum', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel', { mobile: true })
  await openDay(page, workday(1))
  await expect(page.locator('#panel-desks')).toBeVisible()
  await expect(page.locator('#panel-silent')).toBeHidden()
  await page.getByRole('tab', { name: 'Silent Room' }).click()
  await expect(page.locator('#panel-silent')).toBeVisible()
})
