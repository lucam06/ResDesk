/// <reference lib="dom" />
// Screenshots für die README (npm run screenshots): füllt die E2E-Datenbank mit Beispieldaten
// und fotografiert alle Seiten nach docs/screenshots/. Kein Test im eigentlichen Sinn.
import type { Browser, Page } from "@playwright/test";
import { createSession, sql, test, todayBerlin } from "../e2e/fixtures.ts";
import { E2E_URL } from "../e2e/env.ts";

const OUT = "docs/screenshots";
const DESKTOP = { width: 1280, height: 860 };
const MOBILE = { width: 390, height: 844 };

// --- Datumshilfen -------------------------------------------------------------------------

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const isoDow = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay() || 7; // 1 = Mo … 7 = So
const isWorkday = (day: string) => isoDow(day) <= 5;
const nextWorkday = (day: string) => {
  let d = addDays(day, 1);
  while (!isWorkday(d)) d = addDays(d, 1);
  return d;
};

const today = todayBerlin();
/** Der fotografierte Tag: heute, am Wochenende der nächste Werktag */
const DAY = isWorkday(today) ? today : nextWorkday(today);
const MONDAY = addDays(DAY, 1 - isoDow(DAY));
/** Lenas Serie: dienstags und donnerstags auf Platz 3 */
const SERIES_DAYS = [2, 4];
/** Ein Tag ohne eigene Buchung, an dem der Lieblingsplatz belegt ist */
let OTHER_DAY = nextWorkday(DAY);
while (SERIES_DAYS.includes(isoDow(OTHER_DAY)))
  OTHER_DAY = nextWorkday(OTHER_DAY);

// --- Beispieldaten ------------------------------------------------------------------------

const ME = { email: "lena.hoffmann@firma.example", name: "Lena Hoffmann" };
const PEOPLE = [
  ["jonas.weber", "Jonas Weber"],
  ["sarah.klein", "Sarah Klein"],
  ["tim.becker", "Tim Becker"],
  ["mia.schulz", "Mia Schulz"],
  ["david.wolf", "David Wolf"],
  ["lisa.braun", "Lisa Braun"],
  ["felix.neumann", "Felix Neumann"],
  ["anna.richter", "Anna Richter"],
  ["paul.zimmermann", "Paul Zimmermann"],
].map(([user, name]) => ({ email: `${user}@firma.example`, name }));

const EQUIPMENT: Record<string, string[]> = {
  P1: ["2 Monitore", "Dockingstation"],
  P2: ["2 Monitore"],
  P3: ["2 Monitore", "Fensterplatz"],
  P4: ["Stehtisch"],
  P5: ["Dockingstation"],
  P6: ["2 Monitore", "Stehtisch"],
  P7: [],
  P8: ["Fensterplatz"],
};

/** Kleiner, reproduzierbarer Zufall, damit die Bilder bei jedem Lauf gleich aussehen */
function random(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

const at = (day: string, time: string) =>
  sql`(${day}::date + ${time}::time) at time zone 'Europe/Berlin'`;

async function seed() {
  await sql`truncate desk_bookings, room_bookings, desk_series, desk_watches, desk_releases, usage_desk, usage_room, sessions restart identity cascade`;
  await sql`delete from members`;

  await sql`insert into settings (key, value) values ('rules', ${sql.json({
    maxDaysAhead: 60,
    maxRoomMinutes: 180,
    holidayState: "BY",
    checkInRequired: false,
    checkInUntil: "10:00",
  })}) on conflict (key) do update set value = excluded.value`;
  for (const [id, equipment] of Object.entries(EQUIPMENT)) {
    await sql`update desks set equipment = ${equipment} where id = ${id}`;
  }

  await sql`
    insert into members (email, display_name, is_admin, favorite_desk, email_confirmations, calendar_token)
    values (${ME.email}, ${ME.name}, true, 'P3', true, 'beispiel-kalender-adresse-3f9a7c1e5b2d4f6a')`;
  for (const [i, p] of PEOPLE.entries()) {
    await sql`
      insert into members (email, display_name, is_admin, password_hash)
      values (${p.email}, ${p.name}, ${i === 0}, ${i % 3 === 1 ? "nur-ein-beispiel" : null})`;
  }

  // Lenas Serie (4 Wochen, gesetzliche Feiertage ausgenommen) – als echte Serie mit Buchungen
  const until = addDays(DAY, 4 * 7 - 1);
  const [series] = await sql`
    insert into desk_series (member_email, desk_id, weekdays, until)
    values (${ME.email}, 'P3', ${SERIES_DAYS}, ${until}) returning id`;
  const holidays = new Set(["12-25", "12-26", "01-01", "01-06"]);
  const taken = new Map<string, Set<string>>(); // Tag → belegte Plätze
  const book = async (
    desk: string,
    day: string,
    email: string,
    seriesId: number | null = null,
  ) => {
    if (!taken.has(day)) taken.set(day, new Set());
    taken.get(day)!.add(desk);
    await sql`insert into desk_bookings (desk_id, day, member_email, series_id) values (${desk}, ${day}, ${email}, ${seriesId})`;
  };
  for (let d = DAY; d <= until; d = addDays(d, 1)) {
    if (SERIES_DAYS.includes(isoDow(d)) && !holidays.has(d.slice(5)))
      await book("P3", d, ME.email, series.id);
  }
  if (!taken.get(DAY)?.has("P3")) await book("P3", DAY, ME.email);
  await book("P5", nextWorkday(nextWorkday(OTHER_DAY)), ME.email);

  // Kolleginnen und Kollegen: diese und nächste Woche, dienstags bis donnerstags mehr los
  const desks = Object.keys(EQUIPMENT);
  for (let d = MONDAY; d <= addDays(MONDAY, 11); d = addDays(d, 1)) {
    if (!isWorkday(d)) continue;
    const share = [0, 0.45, 0.75, 0.7, 0.65, 0.3][isoDow(d)];
    for (const p of PEOPLE) {
      const forced = d === OTHER_DAY && p === PEOPLE[2]; // Tim sitzt dann auf Lenas Lieblingsplatz
      if (!forced && random(p.email + d) > share) continue;
      const free = desks.filter(
        (x) => !taken.get(d)?.has(x) && (x !== "P3" || forced),
      );
      // Ein paar Plätze bleiben frei, damit man sieht, wie man bucht
      if (free.length <= (d === DAY ? 3 : 1)) break;
      await book(
        forced ? "P3" : free[Math.floor(random(d + p.name) * free.length)],
        d,
        p.email,
      );
    }
  }

  // Silent Room
  const room = async (day: string, from: string, to: string, email: string) =>
    sql`insert into room_bookings (room_id, starts_at, ends_at, member_email)
        values ('silent', ${at(day, from)}, ${at(day, to)}, ${email})`;
  await room(DAY, "08:30", "09:30", PEOPLE[0].email);
  await room(DAY, "11:00", "12:00", ME.email);
  await room(DAY, "13:30", "15:00", PEOPLE[1].email);
  await room(DAY, "16:00", "16:45", PEOPLE[4].email);
  await room(OTHER_DAY, "09:00", "10:30", PEOPLE[3].email);
  await room(OTHER_DAY, "14:00", "15:00", ME.email);

  await sql`insert into desk_watches (member_email, day, desk_id) values (${ME.email}, ${OTHER_DAY}, 'P3')`;

  // Anonyme Nutzung des letzten halben Jahres für die Auslastung
  await sql`
    insert into usage_desk (day, desk_id)
    select d::date, desk.id
    from generate_series(current_date - 182, current_date - 1, interval '1 day') d
    cross join desks desk
    where extract(isodow from d) < 6
      and (abs(hashtext(d::text || desk.id)) % 100) <
          (array[45, 78, 82, 74, 38])[extract(isodow from d)::int] - (abs(hashtext(desk.id)) % 20)`;
  await sql`
    insert into usage_room (day, room_id, minutes)
    select d::date, 'silent', 60 + (abs(hashtext(d::text)) % 16) * 15
    from generate_series(current_date - 182, current_date - 1, interval '1 day') d
    where extract(isodow from d) < 6 and abs(hashtext(d::text || 'r')) % 100 < 70`;
  await sql`
    insert into desk_releases (desk_id, day, released_at)
    select 'P' || (1 + abs(hashtext(d::text)) % 8), d::date, d + interval '10 hours'
    from generate_series(current_date - 60, current_date - 1, interval '1 day') d
    where extract(isodow from d) < 6 and abs(hashtext(d::text || 'x')) % 100 < 15`;
}

// --- Fotografieren ------------------------------------------------------------------------

async function open(
  browser: Browser,
  opts: {
    mobile?: boolean;
    dark?: boolean;
    anonymous?: boolean;
    height?: number;
  } = {},
) {
  const context = await browser.newContext({
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    colorScheme: opts.dark ? "dark" : "light",
    viewport: opts.mobile
      ? MOBILE
      : { ...DESKTOP, height: opts.height ?? DESKTOP.height },
    deviceScaleFactor: opts.mobile ? 2 : 1,
    ...(opts.mobile ? { isMobile: true, hasTouch: true } : {}),
  });
  if (!opts.anonymous) {
    const token = await createSession(ME.email, ME.name, { admin: true });
    await context.addCookies([
      { name: "resdesk_session", value: token, url: E2E_URL },
    ]);
  }
  const page = await context.newPage();
  // Ruhige Bilder: keine Animationen, kein blinkender Cursor
  await page.addInitScript(() => {
    addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent =
        "*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}";
      document.head.append(style);
    });
  });
  return page;
}

async function openDay(page: Page, day: string) {
  await page.goto("/");
  await page.locator(".daystrip__day").first().waitFor();
  await page
    .locator('.daypicker__calendar input[type="date"]')
    .evaluate((el, value) => {
      (el as HTMLInputElement).value = value;
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }, day);
  await page.locator(".fp-desk").first().waitFor();
  await page.waitForLoadState("networkidle");
}

async function shoot(
  page: Page,
  name: string,
  opts: { fullPage?: boolean } = {},
) {
  await page.waitForTimeout(300);
  await page.screenshot({
    path: `${OUT}/${name}.png`,
    fullPage: opts.fullPage ?? true,
  });
}

test.describe.configure({ mode: "serial" });
test.beforeAll(seed);

test("Anmeldung", async ({ browser }) => {
  const page = await open(browser, { anonymous: true });
  await page.goto("/");
  await page.locator(".login__card").waitFor();
  await shoot(page, "anmeldung", { fullPage: false });
});

test("Buchen", async ({ browser }) => {
  for (const dark of [false, true]) {
    const page = await open(browser, { dark });
    await openDay(page, DAY);
    await shoot(page, dark ? "buchen-dunkel" : "buchen");
  }
});

test("Platz belegt: Lieblingsplatz und Benachrichtigung", async ({
  browser,
}) => {
  const page = await open(browser);
  await openDay(page, OTHER_DAY);
  await shoot(page, "buchen-belegt");
});

test("Ausstattung filtern", async ({ browser }) => {
  const page = await open(browser);
  await openDay(page, DAY);
  await page
    .locator(".equip-filter")
    .getByRole("button", { name: "2 Monitore" })
    .click();
  await page.locator(".fp-seat--dim").first().waitFor();
  await shoot(page, "buchen-filter");
  await page
    .locator(".equip-filter")
    .getByRole("button", { name: "Zurücksetzen" })
    .click();
});

test("Silent Room per Ziehen", async ({ browser }) => {
  // Hoch genug, dass nichts scrollt – sonst landet die mitlaufende Kopfzeile mitten im Bild
  const page = await open(browser, { height: 1420 });
  await openDay(page, OTHER_DAY);
  const track = page.locator(".timeline__track");
  const box = (await track.boundingBox())!;
  const slot = box.height / 48;
  const y = (i: number) => box.y + slot * i + slot / 2;
  await page.mouse.move(box.x + 60, y(16)); // 11:00
  await page.mouse.down();
  await page.mouse.move(box.x + 60, y(21), { steps: 5 }); // bis 12:30
  await page.mouse.up();
  await page.locator(".selection-bar").waitFor();
  await shoot(page, "raum-auswahl");
});

test("Meine Buchungen und Serie bearbeiten", async ({ browser }) => {
  const page = await open(browser);
  await page.goto("/#/meine");
  await page.locator(".series__item").first().waitFor();
  await shoot(page, "meine-buchungen", { fullPage: false });
  await page
    .locator(".series__item")
    .first()
    .getByRole("button", { name: "Bearbeiten" })
    .click();
  await page
    .locator(".series")
    .screenshot({ path: `${OUT}/serie-bearbeiten.png` });
});

test("Woche", async ({ browser }) => {
  const page = await open(browser);
  await page.goto("/#/woche");
  await page.waitForLoadState("networkidle");
  await shoot(page, "woche");
});

test("Einstellungen", async ({ browser }) => {
  const page = await open(browser);
  await page.goto("/#/einstellungen");
  await page.locator("#set-feed").waitFor();
  await page.waitForLoadState("networkidle");
  await shoot(page, "einstellungen");
});

test("Verwaltung", async ({ browser }) => {
  const page = await open(browser);
  for (const [section, ready] of [
    ["mitglieder", ".admin-table"],
    ["plaetze", ".admin-list"],
    ["grundriss", ".editor__grid"],
    ["regeln", "#max-days"],
    ["auslastung", ".kpi"],
  ]) {
    await page.goto(`/#/admin/${section}`);
    await page.locator(ready).first().waitFor();
    await page.waitForLoadState("networkidle");
    // Im Editor einen Platz auswählen, damit man die Bearbeitung sieht
    if (section === "grundriss")
      await page.locator(".editor__item", { hasText: "Platz 5" }).click();
    await shoot(page, `admin-${section}`);
  }
});

test("Handy", async ({ browser }) => {
  const page = await open(browser, { mobile: true });
  await openDay(page, DAY);
  await shoot(page, "handy-buchen", { fullPage: false });
  // Zu den Reitern scrollen: Grundriss bzw. Zeitleiste füllen dann das Bild
  const toTabs = () =>
    page.locator('[role="tablist"]').evaluate((el) => {
      // Die Tagesauswahl bleibt oben stehen – die Reiter direkt darunter platzieren
      const sticky =
        document.querySelector(".daypicker")?.getBoundingClientRect().height ??
        0;
      scrollTo(0, el.getBoundingClientRect().top + scrollY - sticky - 8);
    });
  await toTabs();
  await shoot(page, "handy-plaetze", { fullPage: false });
  await page.getByRole("tab", { name: "Silent Room" }).click();
  await page.locator("#panel-silent").waitFor();
  await toTabs();
  await shoot(page, "handy-raum", { fullPage: false });
  await page.goto("/#/woche");
  await page.waitForLoadState("networkidle");
  await shoot(page, "handy-woche", { fullPage: false });
});
