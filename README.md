# ResDesk

Einfaches Tisch-Reservierungstool für die Abteilung:

- **8 Arbeitsplätze**, ganztägig buchbar (eine Buchung pro Person und Tag)
- **Silent Room**, im Viertelstundenraster buchbar (07:00–19:00, einstellbar in `src/config.ts`)
- Login per Einmal-Code an die Firmen-E-Mail, nur für freigeschaltete Personen

**Technik:** Vue 3 + TypeScript + Vite (statische Seite) · Supabase (Postgres, Auth) als Backend.
Alle Regeln (keine Doppelbuchung, nur eigene Buchungen stornieren, keine Buchung in der
Vergangenheit) setzt die Datenbank durch, nicht nur die Oberfläche.

## Projektstruktur

```
src/
  App.vue                  Login oder Buchungsseite
  components/
    LoginForm.vue          E-Mail → Code → angemeldet
    BookingPage.vue        Datumsauswahl, lädt und speichert Buchungen
    DeskGrid.vue           Kacheln der Arbeitsplätze
    RoomSchedule.vue       Viertelstundenraster für Räume
  lib/                     Supabase-Client, Datumsfunktionen, Fehlermeldungen
  config.ts                Buchungszeiten des Raums
supabase/
  schema.sql               Tabellen, Regeln, Row Level Security
  seed.sql                 Plätze, Raum, Mitglieder
  cleanup.sql              Optional: alte Buchungen nach 30 Tagen löschen
```

## Supabase einrichten (einmalig)

1. Auf [supabase.com](https://supabase.com) ein Projekt anlegen, **Region: Frankfurt (eu-central-1)**.
2. **SQL Editor:** erst `supabase/schema.sql`, dann `supabase/seed.sql` ausführen.
   Vorher in `seed.sql` die echten Mitglieder eintragen.
3. **Authentication → Sign In / Providers:**
   - „Allow new users to sign up“ **ausschalten**
   - Unter „Email“ die OTP-Gültigkeit nach Bedarf setzen (z. B. 600 s)
4. **Authentication → Emails → Templates → „Magic Link“:** Den Text so ändern, dass er den Code
   enthält, z. B. `Dein ResDesk-Code: {{ .Token }}`
5. **Authentication → Emails → SMTP Settings:** Einen eigenen SMTP-Server eintragen.
   Der eingebaute Mailversand von Supabase schickt nur an Mitglieder des Supabase-Teams und ist stark
   begrenzt.
6. **Authentication → Users → „Invite user“:** Jede Person aus `members` einladen.
7. Optional: **Integrations → Cron** aktivieren und `supabase/cleanup.sql` ausführen.

**Person hinzufügen:** Zeile in `members` anlegen (E-Mail kleingeschrieben) und unter
Authentication → Users einladen. **Person entfernen:** Zeile in `members` löschen und den Nutzer
löschen.

## Lokal starten

```bash
cp .env.example .env.local   # Supabase-URL und Publishable Key eintragen
npm run dev                  # http://localhost:5173
```

`npm run build` prüft die Typen und erzeugt die fertige Seite in `dist/`.

## Hosting

Die App ist eine reine statische Seite (`dist/`) und läuft auf jedem Static Hosting.

- **GitHub Pages:** Der Workflow `.github/workflows/deploy-pages.yml` ist vorbereitet und wird
  manuell gestartet. Bei einem **privaten Repo** setzt Pages GitHub Pro, Team oder Enterprise voraus.
  Die Seite selbst ist trotzdem öffentlich erreichbar; die Daten schützt der Login.
- **Alternative für private Repos ohne Abo:** Cloudflare Pages, Netlify oder Vercel
  (Build-Befehl `npm run build`, Ausgabeordner `dist`).

Bei jedem Push prüft `.github/workflows/ci.yml`, ob das Projekt baut.

## Entwicklungsumgebung

Entwickelt wird in einem **DevContainer**. Alle Werkzeuge (Node.js, TypeScript, GitHub CLI,
Editor-Erweiterungen) laufen im Container, lokal muss man nichts davon installieren.

### Option 1: GitHub Codespaces (ohne lokale Installation)

Im GitHub-Repo auf **Code → Codespaces → Create codespace** klicken. Die Umgebung startet im
Browser oder in VS Code.

### Option 2: Lokal mit VS Code

Voraussetzungen:

- [VS Code](https://code.visualstudio.com/) mit der Erweiterung **Dev Containers**
  (`ms-vscode-remote.remote-containers`)
- Docker Desktop (Windows/macOS) oder Docker Engine / Podman (Linux)

Danach das Repo klonen, in VS Code öffnen und **„Reopen in Container“** wählen.

> **Windows-Tipp:** Das Repo innerhalb von WSL2 klonen (nicht unter `C:\`). Das ist deutlich schneller.
>
> **Podman:** In den VS-Code-Einstellungen `dev.containers.dockerPath` auf `podman` setzen.

### Option 3: JetBrains (WebStorm, IntelliJ)

Über **Remote Development → Dev Containers** das Repo öffnen. Die Konfiguration wird automatisch erkannt.

## Konventionen

- Zeilenenden sind immer LF (`.gitattributes`, `.editorconfig`).
- Code wird beim Speichern mit Prettier formatiert.
- Zeitzone im Container: `Europe/Berlin`
