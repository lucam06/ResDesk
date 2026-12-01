# ResDesk

Einfaches Tisch-Reservierungstool für die Abteilung:

![Buchungsseite: Grundriss mit freien und belegten Plätzen, „Dein Tag“ und der Zeitplan des Silent Rooms](docs/screenshots/buchen.png)

- **8 Arbeitsplätze**, ganztägig buchbar (eine Buchung pro Person und Tag); Plätze und Räume
  lassen sich in der Verwaltung ergänzen und im Grundriss anordnen
- **Silent Room**, im Viertelstundenraster buchbar (07:00–19:00, einstellbar in `src/config.ts`)
- Login per 8-stelligem Einmal-Code an die Firmen-E-Mail, nur für freigeschaltete Personen.
  Optional kann jede Person unter *Einstellungen* ein Passwort festlegen und sich damit anmelden
  (scrypt-Hash, nach 5 Fehlversuchen 15 Minuten gesperrt; Admins können Passwörter zurücksetzen)
- Buchungen werden nach 30 Tagen automatisch gelöscht; für die Auslastungsstatistik bleibt nur
  anonym erhalten, welcher Platz an welchem Tag belegt war (gut ein Jahr lang)

**Funktionen**

- **Grundriss** der Abteilung: freien Tisch anklicken und gebucht
- **Ausstattung pro Platz** (z. B. „2 Monitore“, „Stehtisch“) mit Filter im Grundriss
- **Wochenleiste** mit Belegung je Tag, **„Dein Tag“** mit den eigenen Buchungen
- **Silent Room als Zeitleiste**: Zeitraum ziehen bzw. Start und Ende antippen
- **Meine Buchungen**: alle kommenden Buchungen, Export in den Kalender (.ics)
- **Kalender-Abo**: persönliche Adresse für Outlook, Apple oder Google Kalender, die sich selbst
  aktuell hält (Einstellungen → Kalender-Abo)
- **Platz regelmäßig buchen**, z. B. jeden Dienstag für 8 Wochen (belegte Tage werden übersprungen).
  Serien lassen sich später bearbeiten oder mit einem Klick komplett beenden
- **Wochenübersicht**: wer ist wann im Büro
- **Benachrichtigen, wenn frei**: Glocke an belegten Plätzen (oder „irgendein Platz“, wenn alles
  belegt ist) – eine Mail, sobald der Platz frei wird
- **Lieblingsplatz** mit Ein-Klick-Buchung, optional **Bestätigung per E-Mail** mit Kalenderdatei
- **Verwaltung im Browser** für Admins: Mitglieder, Plätze & Räume und ein **Grundriss-Editor**
  (Plätze/Räume per Klick oder Ziehen anordnen, Stuhlseite, Rastergröße)
- **Auslastung** für Admins: Platzauslastung nach Wochentag, pro Woche und pro Platz, Raumstunden
  und Freigaben – nur Zählungen, ohne Personen
- **Live-Aktualisierung**: Buchungen anderer erscheinen sofort, ohne Neuladen
- **Buchungsregeln** (Verwaltung → Regeln): wie weit im Voraus gebucht werden darf, wie lange der
  Raum am Stück belegt werden darf und gesetzliche Feiertage eines Bundeslands sperren
- **Check-in** (optional): Wer bis zur eingestellten Uhrzeit nicht eincheckt, verliert den Platz für
  den Tag – andere können ihn dann buchen
- Funktioniert am Handy und lässt sich dort wie eine App installieren

**Technik:** Vue 3 + Vite (Frontend) · Node.js 26 + Hono (Backend, TypeScript) · PostgreSQL 18 ·
alles in Docker Compose.

**Dokumentation**

- [Anleitung für Mitarbeitende](docs/anleitung-mitarbeitende.md): Buchen, Silent Room, Serien, Kalender, Handy
- [Admin-Handbuch](docs/admin-handbuch.md): Verwaltung im Browser, Server, Oracle Cloud, Sicherheit, Backups, Neuaufbau

Die Regeln (keine Doppelbuchung, keine Überschneidung im Raum, Viertelstundenraster) setzt die
**Datenbank** durch. Selbst bei zwei gleichzeitigen Klicks kann nichts doppelt vergeben werden.

## So sieht es aus

Alle Bilder zeigen Beispieldaten aus Sicht von *Lena Hoffmann* (Admin). Sie entstehen automatisch
mit `npm run screenshots` (siehe [Tests](#tests)).

### Buchen

Oben die Woche mit der Belegung je Tag, darunter **„Dein Tag“**, der **Grundriss** und der
**Zeitplan des Silent Rooms**. Ein freier Tisch wird mit einem Klick gebucht.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/buchen-belegt.png" alt="Lieblingsplatz belegt: Hinweis und aktive Glocke an Platz 3"></td>
    <td width="50%"><img src="docs/screenshots/raum-auswahl.png" alt="Silent Room: Zeitraum 11:00 bis 12:30 gezogen, Leiste mit Buchen-Knopf"></td>
  </tr>
  <tr>
    <td><b>Lieblingsplatz belegt?</b> Die Glocke am Platz schickt eine Mail, sobald er frei wird.</td>
    <td><b>Silent Room:</b> Zeitraum mit der Maus ziehen (oder Start und Ende antippen), dann buchen.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/buchen-filter.png" alt="Filter „2 Monitore“: nicht passende Plätze sind abgeblendet"></td>
    <td><img src="docs/screenshots/buchen-dunkel.png" alt="Buchungsseite im dunklen Design"></td>
  </tr>
  <tr>
    <td><b>Nach Ausstattung filtern:</b> unpassende Plätze werden abgeblendet.</td>
    <td><b>Dunkles Design</b> folgt automatisch der Systemeinstellung.</td>
  </tr>
</table>

### Meine Buchungen und regelmäßige Buchungen

Alle kommenden Buchungen mit Kalenderexport, aktive Benachrichtigungen und die **Serien**. Eine
Serie lässt sich nachträglich ändern (kommende Termine werden ersetzt) oder mit einem Klick beenden.

<table>
  <tr>
    <td width="66%"><img src="docs/screenshots/meine-buchungen.png" alt="Meine Buchungen: Liste nach Tagen, rechts Benachrichtigungen und Serien"></td>
    <td width="34%"><img src="docs/screenshots/serie-bearbeiten.png" alt="Serie bearbeiten: Platz, Wochentage Di und Do, Enddatum"></td>
  </tr>
</table>

### Woche und Einstellungen

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/woche.png" alt="Wochenübersicht: Personen in Zeilen, Tage in Spalten, gebuchter Platz je Tag"></td>
    <td width="50%"><img src="docs/screenshots/einstellungen.png" alt="Einstellungen: Anzeigename, Lieblingsplatz, Mail-Bestätigung, Kalender-Abo, Passwort"></td>
  </tr>
  <tr>
    <td><b>Wer ist wann im Büro?</b> Praktisch zum Abstimmen im Team.</td>
    <td><b>Einstellungen:</b> Lieblingsplatz, Bestätigung per Mail, Kalender-Abo und optionales Passwort.</td>
  </tr>
</table>

### Am Handy

<table>
  <tr>
    <td width="25%"><img src="docs/screenshots/handy-buchen.png" alt="Handy: Woche und Dein Tag"></td>
    <td width="25%"><img src="docs/screenshots/handy-plaetze.png" alt="Handy: Reiter Arbeitsplätze mit Grundriss"></td>
    <td width="25%"><img src="docs/screenshots/handy-raum.png" alt="Handy: Reiter Silent Room mit Zeitplan"></td>
    <td width="25%"><img src="docs/screenshots/handy-woche.png" alt="Handy: Wochenübersicht"></td>
  </tr>
</table>

### Verwaltung (nur Admins)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-mitglieder.png" alt="Verwaltung Mitglieder: Tabelle mit Passwort- und Admin-Spalte"></td>
    <td width="50%"><img src="docs/screenshots/admin-plaetze.png" alt="Verwaltung Plätze und Räume mit Ausstattung je Platz"></td>
  </tr>
  <tr>
    <td><b>Mitglieder</b> freischalten, Admin-Rechte vergeben, Passwörter zurücksetzen.</td>
    <td><b>Plätze & Räume</b> anlegen, umbenennen und mit Ausstattung versehen.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/admin-grundriss.png" alt="Grundriss-Editor: Platz 5 ausgewählt, Stuhlseite wählbar"></td>
    <td><img src="docs/screenshots/admin-regeln.png" alt="Buchungsregeln: Vorausbuchung, Raumdauer, Feiertage, Check-in"></td>
  </tr>
  <tr>
    <td><b>Grundriss-Editor:</b> Plätze per Klick oder Ziehen anordnen, Stuhlseite und Rastergröße.</td>
    <td><b>Regeln:</b> Vorausbuchung, maximale Raumdauer, Feiertage, Check-in.</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/admin-auslastung.png" alt="Auslastung: Kennzahlen, Diagramme nach Wochentag und Kalenderwoche, Auslastung pro Platz"></td>
    <td><img src="docs/screenshots/anmeldung.png" alt="Anmeldung per Code oder Passwort"></td>
  </tr>
  <tr>
    <td><b>Auslastung:</b> nur anonyme Zählungen, auch als Tabelle.</td>
    <td><b>Anmeldung</b> per Einmal-Code an die Firmen-E-Mail oder per Passwort.</td>
  </tr>
</table>

## Projektstruktur

```
src/                     Frontend (Vue)
  components/            Seiten (BookingPage, MyBookingsPage, WeekPage, SettingsPage,
                         AdminPage …) und Bausteine (FloorPlan, RoomSchedule, DayPicker …)
  lib/                   API-Client, Routing, Datums- und Grundriss-Hilfen, Meldungen, Icons
  styles/                Design-Tokens und Styles, nach Bereichen aufgeteilt (index.css: Reihenfolge)
  config.ts              Buchungszeiten des Raums
public/                  Favicon, App-Icons, Web-App-Manifest
server/                  Backend (wird von Node.js direkt als TypeScript ausgeführt)
  index.ts               Einstieg: Migrationen, Aufräum- und Check-in-Job, Serverstart
  app.ts                 Die HTTP-App mit allen Routen (auch für Tests)
  auth.ts, password.ts   Login per Code oder Passwort, Sitzungen
  security.ts            Herkunftsprüfung, Begrenzung pro Absender, Sicherheits-Header
  bookings.ts, series.ts Buchungen und regelmäßige Buchungen
  rules.ts, holidays.ts  Buchungsregeln und gesetzliche Feiertage
  watches.ts, checkin.ts „Benachrichtigen, wenn frei“ und Check-in/Freigabe
  events.ts              Live-Aktualisierung (Server-Sent Events)
  me.ts                  Profil, Kalenderexport und Kalender-Abo
  admin.ts, stats.ts     Verwaltung und Auslastung
  cleanup.ts             Alte Daten löschen (vorher anonyme Nutzung für die Statistik merken)
  cli.ts                 Mitglieder verwalten
db/migrations/           SQL-Schema, wird beim Start automatisch eingespielt
ops/backup.sh            Tägliche Datensicherung (Dienst „backup“)
test/api, test/unit      API-Tests (gegen eine Test-Datenbank) und Unit-Tests
test/e2e                 Browser-Tests inkl. Barrierefreiheit (Playwright)
test/screenshots         Beispieldaten und Screenshots für diese README
docs/                    Anleitungen (Mitarbeitende, Admin) und Screenshots (von `npm run screenshots` erzeugt)
compose.yaml             Betrieb: App + Datenbank + Datensicherung
.devcontainer/           Entwicklung: Dev-Container + Datenbank + Mail-Testpostfach
```

## Entwickeln

Entwickelt wird im **DevContainer**. Er startet automatisch drei Container: die
Entwicklungsumgebung, **PostgreSQL** und **Mailpit** (fängt alle Mails ab). Lokal muss man außer
Docker und VS Code nichts installieren.

**Öffnen**

- **VS Code:** Repo öffnen → „Reopen in Container“ (Erweiterung *Dev Containers* nötig)
- **GitHub Codespaces:** Code → Codespaces → Create codespace
- **JetBrains:** Remote Development → Dev Containers

> **Windows:** Repo innerhalb von WSL2 klonen, nicht unter `C:\`. Das ist deutlich schneller.
> **Podman:** In VS Code `dev.containers.dockerPath` auf `podman` setzen.

**Starten** (im Terminal des Containers)

```bash
npm run member add vorname.nachname@firma.de "Vorname Nachname"   # sich selbst freischalten
npm run dev                                                       # Backend + Frontend
```

| Adresse | Was |
|---|---|
| http://localhost:5173 | ResDesk |
| http://localhost:8025 | Mailpit: hier landen die Login-Codes |

Die Entwicklungsdatenbank liegt in einem Docker-Volume und bleibt bei Neustarts erhalten.

## Mitglieder verwalten

```bash
npm run member list
npm run member add vorname.nachname@firma.de "Vorname Nachname"
npm run member remove vorname.nachname@firma.de   # löscht auch Buchungen und Sitzungen
npm run member admin vorname.nachname@firma.de    # Admin-Rechte geben (… off: entziehen)
```

Wer Admin ist, kann Mitglieder, Plätze und Räume danach auch im Browser unter **Admin** verwalten.
Das erste Admin-Konto muss per Kommandozeile gesetzt werden.

Auf dem Server: `docker compose exec app node server/cli.ts list` (usw.).

## Betrieb auf einem Server

Voraussetzung: ein Rechner mit Docker, z. B. ein interner Server oder eine VM.

```bash
git clone https://github.com/lucam06/ResDesk.git && cd ResDesk
cp .env.example .env        # Passwort, SMTP-Zugang usw. eintragen
docker compose up -d --build
docker compose exec app node server/cli.ts add vorname.nachname@firma.de "Vorname Nachname"
```

Die Datenbank startet automatisch mit, die App wartet, bis sie bereit ist. Das Schema wird beim
Start eingespielt. ResDesk ist dann unter Port 3000 erreichbar (änderbar über `APP_PORT`). Der Port lauscht standardmäßig nur lokal; für den Zugriff im Netz `APP_BIND=0.0.0.0` in `.env` setzen.

**Wichtig:**

- **HTTPS:** Davor gehört ein Reverse Proxy mit Zertifikat (z. B. Caddy, Traefik oder der
  vorhandene Firmen-Proxy). Ohne HTTPS muss `COOKIE_SECURE=false` gesetzt werden, aber nur für Tests.
- **Mailversand:** Ohne `SMTP_HOST` stehen die Login-Codes nur im Log (`docker compose logs app`).
  Für den echten Betrieb einen SMTP-Zugang eintragen (z. B. vom Firmen-Mailserver).
- **Datensicherung:** läuft automatisch, siehe unten.
- **Update:** `git pull && docker compose up -d --build`

### Sicherheit

- **Anmeldung:** Codes gelten 10 Minuten und einmalig, höchstens 5 Versuche pro Code. Passwörter
  werden nur als scrypt-Hash gespeichert; nach 5 Fehlversuchen ist die Passwort-Anmeldung eines
  Kontos 15 Minuten gesperrt (die Anmeldung per Code bleibt möglich). Antworten verraten nicht, ob
  eine E-Mail-Adresse freigeschaltet ist.
- **Begrenzung pro Absender:** Code anfordern (10), Code prüfen und Passwort-Anmeldung (je 30) pro
  IP-Adresse und 15 Minuten. Zusätzlich gehen pro E-Mail-Adresse höchstens 5 Code-Mails pro Stunde raus, egal von
  welcher IP (gegen Mail-Fluten an Mitglieder). Hinter einem Reverse Proxy `TRUST_PROXY=true` setzen, sonst teilen
  sich alle den Zähler des Proxys.
- **Herkunft:** Schreibende Anfragen von fremden Websites werden abgelehnt (`Origin`/`Sec-Fetch-Site`),
  zusätzlich zu `SameSite`-Cookies.
- **Header:** Sicherheits-Header für alle Antworten, in Produktion mit Content-Security-Policy.
- **Bekannte Grenze:** Wer eine E-Mail-Adresse kennt, kann durch Fehlversuche deren
  Passwort-Anmeldung für 15 Minuten sperren. Die Anmeldung per Code ist davon nicht betroffen.

### Datensicherung

Der Dienst `backup` sichert die Datenbank beim Start und danach täglich um 2 Uhr nach `./backups`
(z. B. `resdesk-2026-12-01_020000.sql.gz`). Sicherungen, die älter als 14 Tage sind, werden
gelöscht. Uhrzeit und Aufbewahrung lassen sich über `BACKUP_HOUR` und `BACKUP_KEEP_DAYS` in `.env`
ändern. Für echte Sicherheit den Ordner zusätzlich auf ein anderes System kopieren (z. B. per
Firmen-Backup).

```bash
docker compose logs backup                                   # letzte Sicherungen ansehen
docker compose exec backup sh /ops/backup.sh --once          # sofort sichern
```

**Wiederherstellen** (überschreibt die aktuelle Datenbank):

```bash
docker compose stop app
gunzip -c backups/resdesk-2026-12-01_020000.sql.gz | docker compose exec -T db psql -U resdesk -d resdesk
docker compose start app
```

## Oracle Cloud (kostenlos) mit HTTPS, Basic-Auth und fail2ban

ResDesk läuft in Oracles *Always Free*-Angebot. Davor steht **Caddy** (HTTPS-Zertifikat automatisch,
HSTS, Basic-Auth als zweite Hürde vor der ResDesk-Anmeldung). **fail2ban** sperrt IP-Adressen mit
vielen Fehlversuchen. Als Adresse dient eine kostenlose Subdomain (z. B. von DuckDNS oder ipv64.net).

**1. VM anlegen**

- Oracle Cloud → Compute → Instanz, Image *Ubuntu 24.04*. Bevorzugt Shape *VM.Standard.A1.Flex*
  (ARM, bis 4 CPUs/24 GB gratis); alternativ *VM.Standard.E2.1.Micro* (1 GB RAM, siehe Swap).
- Security List (Ingress): Port **22** (SSH, am besten nur deine IP), **80** und **443**.
- Auf Wunsch auf „Pay As You Go“ upgraden (kostet im Free-Rahmen nichts): sonst kann Oracle
  Free-Instanzen mit dauerhaft sehr geringer Auslastung als „idle“ zurückfordern.

**2. Subdomain auf die VM zeigen lassen**

Beim DNS-Anbieter die Subdomain auf die öffentliche IP der VM zeigen lassen: bei DuckDNS auf
duckdns.org beim Eintrag die IP in das Feld *current ip* schreiben und *update ip* klicken (bei
ipv64.net: A-Eintrag, TTL 60). Prüfen: `nslookup deine-subdomain.duckdns.org`.

**3. Server vorbereiten** (per SSH)

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER      # danach neu einloggen
sudo apt-get install -y fail2ban unattended-upgrades
```

Bei der 1-GB-Maschine zusätzlich Swap anlegen, sonst kann der Build wegen Speichermangel abbrechen:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**4. ResDesk einrichten**

```bash
git clone https://github.com/lucam06/ResDesk.git && cd ResDesk
cp .env.example .env
docker run --rm -it caddy:2 caddy hash-password    # Teampasswort eingeben → Hash kopieren
```

In `.env` eintragen: `POSTGRES_PASSWORD`, `APP_URL=https://deine-subdomain.duckdns.org`,
`TRUST_PROXY=true`, `COMPOSE_PROFILES=https`, `SITE_ADDRESS=deine-subdomain.duckdns.org`,
`BASIC_AUTH_USER`, `BASIC_AUTH_HASH='…'` (**in einfachen Anführungszeichen**) sowie die SMTP-Daten.

```bash
docker compose up -d --build
docker compose logs -f caddy        # Zertifikat wird beim ersten Aufruf geholt
docker compose exec app node server/cli.ts add vorname.nachname@firma.de "Vorname Nachname"
docker compose exec app node server/cli.ts admin vorname.nachname@firma.de
```

Beim Aufruf fragt der Browser zuerst nach Benutzer und Passwort (Basic-Auth), danach folgt die
ResDesk-Anmeldung. Ausgenommen sind das **Kalender-Abo** (`/api/calendar/…`, Kalenderprogramme können sich dort nicht
anmelden; die Adresse enthält einen geheimen Token) sowie Manifest und Icons (Browser laden sie ohne
Zugangsdaten, sonst klappt die Installation als Handy-App nicht).

**5. fail2ban einrichten**

```bash
sudo cp ops/fail2ban/caddy-resdesk.conf /etc/fail2ban/filter.d/
sudo cp ops/fail2ban/jail.local /etc/fail2ban/jail.d/caddy-resdesk.local   # logpath prüfen!
sudo systemctl restart fail2ban
sudo fail2ban-client status caddy-resdesk
sudo fail2ban-regex ~/ResDesk/logs/caddy/access.log /etc/fail2ban/filter.d/caddy-resdesk.conf   # Filter testen
```

Gesperrt wird nach 8 Fehlversuchen (falsches Basic-Auth-Passwort oder ausgelöste Begrenzung der App)
innerhalb von 10 Minuten für 1 Stunde. Entsperren: `sudo fail2ban-client set caddy-resdesk unbanip <IP>`.

**6. Mailversand**

Oracle sperrt ausgehend Port 25, Port 587/465 geht. Du brauchst einen externen SMTP-Dienst
(z. B. Brevo oder Mailjet mit Gratis-Kontingent, oder Oracle Email Delivery). Zugangsdaten in
`SMTP_*` und `MAIL_FROM` eintragen. Für die Absender-Domain SPF und DKIM einrichten, sonst landen
die Codes im Spam.

**7. Backups außerhalb der VM sichern** (Oracle Object Storage, 10 GiB gratis)

`./backups` liegt auf derselben VM. Fällt sie aus, sind die Sicherungen mit weg. Darum werden sie
zusätzlich in einen Bucket kopiert.

1. In der Oracle-Konsole: *Object Storage → Buckets → Create bucket*, Name `resdesk-backups`,
   Tier *Standard*. Auf der Detailseite den **Namespace** notieren.
2. Profil → *Customer secret keys* → *Generate secret key*. **Secret sofort kopieren** (wird nur einmal
   angezeigt), dazu den *Access key*.
3. Auf der VM rclone installieren und einen Zugang einrichten:

```bash
curl -fsSL https://rclone.org/install.sh | sudo bash
rclone config      # n (neu) → Name: oci → Typ: s3 → Provider: Other
                   # Access key und Secret eintragen, Region: eu-frankfurt-1 (oder deine),
                   # Endpoint: https://NAMESPACE.compat.objectstorage.REGION.oraclecloud.com
                   # alles andere mit Enter bestätigen
rclone lsd oci:                                    # Test: der Bucket muss in der Liste stehen
sh ~/ResDesk/ops/backup-offsite.sh                 # erste Kopie
rclone ls oci:resdesk-backups                      # die Sicherungen sind jetzt im Bucket
```

4. Täglich automatisch, eine halbe Stunde nach der Sicherung (2 Uhr):

```bash
(crontab -l 2>/dev/null; echo '30 2 * * * sh $HOME/ResDesk/ops/backup-offsite.sh >> $HOME/backup-offsite.log 2>&1') | crontab -
```

Das Skript [ops/backup-offsite.sh](ops/backup-offsite.sh) kopiert nur (spiegelt nicht) und löscht im
Bucket Dateien nach `OFFSITE_KEEP_DAYS` Tagen (Standard 60). Einmal pro Quartal lohnt sich ein
**Wiederherstellungstest**: eine Datei aus dem Bucket holen (`rclone copy oci:resdesk-backups/<Datei>
~/restore-test/`) und mit `gunzip -c <Datei> | head` prüfen, dass sie lesbar ist.

**Schutzschichten:** Firewall (nur 22/80/443) → fail2ban → Caddy mit HTTPS, HSTS und Basic-Auth →
ResDesk-Anmeldung (Mail-Code oder Passwort, nur freigeschaltete Mitglieder, Begrenzung pro IP und
höchstens 5 Code-Mails pro Adresse und Stunde). Update: `git pull && docker compose up -d --build`.

## Tests

```bash
npm test                              # API- und Unit-Tests
npx playwright install chromium       # nur außerhalb des Dev-Containers nötig (dort automatisch erledigt)
npm run test:e2e                      # Browser-Tests (baut die App und startet einen eigenen Server)
npm run screenshots                   # Screenshots für die README neu erzeugen
```

Die API-Tests laufen gegen eine eigene Datenbank `resdesk_test` auf demselben PostgreSQL-Server wie
`DATABASE_URL`. Sie wird bei jedem Lauf neu angelegt; die Entwicklungsdatenbank bleibt unberührt.
Mails werden in Tests nicht verschickt, sondern im Speicher gesammelt.

Die Browser-Tests (Playwright, `test/e2e/`) starten ResDesk auf Port 4173 mit einer eigenen
Datenbank `resdesk_e2e` und prüfen die Hauptwege: Buchen, Live-Aktualisierung, Raum per Maus und
Tastatur, Handy-Ansicht. Außerdem prüfen sie jede Seite hell, dunkel und auf dem Handy automatisch
auf Barrierefreiheit (WCAG 2.1 AA mit axe). Die CI führt beide Testarten bei jedem Push mit einer eigenen
PostgreSQL-Instanz aus.

`npm run screenshots` nutzt denselben Testserver, füllt `resdesk_e2e` mit Beispieldaten
(Mitglieder, Buchungen, Serie, Raumzeiten, ein halbes Jahr Auslastung) und legt die Bilder in
`docs/screenshots/` ab. Die Daten hängen vom heutigen Datum ab; nach UI-Änderungen einfach neu
erzeugen und mit einchecken.

## Datenbank ändern

Neue Datei in `db/migrations/` anlegen, z. B. `012_neue_spalte.sql`. Sie wird beim nächsten Start
genau einmal ausgeführt. Bereits ausgeführte Migrationen nicht mehr ändern.

## Konventionen

- Zeilenenden sind immer LF (`.gitattributes`, `.editorconfig`).
- Code wird beim Speichern mit Prettier formatiert.
- `npm run build` prüft die Typen von Frontend und Backend. Die CI auf GitHub prüft außerdem, ob das
  Docker-Image baut.
