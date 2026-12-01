// Barrierefreiheit: automatische Prüfung aller Seiten nach WCAG 2.1 AA (axe), hell und dunkel.
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { clearBookings, expect, openDay, pageAs, sql, test, workday } from './fixtures.ts'

const PAGES: { name: string; open: (page: Page) => Promise<void>; admin?: boolean }[] = [
  { name: 'Buchen', open: (p) => openDay(p, workday(1)) },
  { name: 'Meine Buchungen', open: (p) => p.goto('/#/meine').then(() => p.locator('.page-head').waitFor()) },
  { name: 'Woche', open: (p) => p.goto('/#/woche').then(() => p.locator('.week, .card').first().waitFor()) },
  { name: 'Einstellungen', open: (p) => p.goto('/#/einstellungen').then(() => p.locator('#set-feed').waitFor()) },
  { name: 'Admin Mitglieder', admin: true, open: (p) => p.goto('/#/admin/mitglieder').then(() => p.locator('.admin-table').waitFor()) },
  { name: 'Admin Plätze', admin: true, open: (p) => p.goto('/#/admin/plaetze').then(() => p.locator('.admin-list').first().waitFor()) },
  { name: 'Admin Grundriss', admin: true, open: (p) => p.goto('/#/admin/grundriss').then(() => p.locator('.editor__grid').waitFor()) },
  { name: 'Admin Regeln', admin: true, open: (p) => p.goto('/#/admin/regeln').then(() => p.locator('#max-days').waitFor()) },
  { name: 'Admin Auslastung', admin: true, open: (p) => p.goto('/#/admin/auslastung').then(() => p.locator('.kpi').first().waitFor()) },
]

/** WCAG 2.1 A/AA prüfen; Animationen abwarten, damit Farben final sind */
async function audit(page: Page) {
  await page.waitForTimeout(400)
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  return result.violations.map((v) => ({
    id: v.id,
    impact: v.impact,
    help: v.help,
    targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
  }))
}

test.beforeAll(async () => {
  await clearBookings()
  // Etwas Inhalt, damit belegte Plätze, Buchungen und Statistik geprüft werden
  await sql`insert into members (email, display_name) values ('ben@example.com', 'Ben Muster') on conflict do nothing`
  await sql`insert into desk_bookings (desk_id, day, member_email) values ('P2', ${workday(1)}, 'ben@example.com')`
  await sql`insert into usage_desk (day, desk_id) values (current_date - 1, 'P1') on conflict do nothing`
})
test.afterAll(async () => {
  await clearBookings()
  await sql`truncate usage_desk`
})

test('Anmeldeseite', async ({ page }) => {
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await page.goto('/')
    await page.locator('.login__card').waitFor()
    expect(await audit(page), `Anmeldung (${scheme})`).toEqual([])
    await page.getByRole('radio', { name: 'Passwort' }).click()
    expect(await audit(page), `Anmeldung Passwort (${scheme})`).toEqual([])
    await page.getByRole('radio', { name: 'Code per E-Mail' }).click()
  }
})

for (const scheme of ['light', 'dark'] as const) {
  for (const p of PAGES) {
    test(`${p.name} (${scheme === 'light' ? 'hell' : 'dunkel'})`, async ({ browser }) => {
      const page = await pageAs(browser, 'chef@example.com', 'Chefin', { admin: true })
      await page.emulateMedia({ colorScheme: scheme })
      await p.open(page)
      expect(await audit(page)).toEqual([])
    })
  }
}

// Auf dem Handy sind manche Texte gekürzt oder ausgeblendet – deshalb jede Seite auch dort prüfen
for (const p of PAGES) {
  test(`${p.name} (Handy)`, async ({ browser }) => {
    const page = await pageAs(browser, 'chef@example.com', 'Chefin', { admin: true, mobile: true })
    await p.open(page)
    expect(await audit(page)).toEqual([])
  })
}

test('Raum-Reiter auf dem Handy', async ({ browser }) => {
  const page = await pageAs(browser, 'anna@example.com', 'Anna Beispiel', { mobile: true })
  await openDay(page, workday(1))
  await page.getByRole('tab', { name: 'Silent Room' }).click()
  expect(await audit(page)).toEqual([])
})
