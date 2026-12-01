# ResDesk – Admin-Handbuch

Für die Person, die ResDesk betreibt: Bedienung der Verwaltung im Browser, Betrieb auf dem Server,
Oracle Cloud, Sicherheit, Backups und Neuaufbau nach einem Ausfall.

> **Keine Geheimnisse in dieses Dokument schreiben** (Passwörter, Schlüssel, `.env`-Inhalt). Die gehören
> in einen Passwortmanager. Platzhalter in `<spitzen Klammern>` ersetzt du durch deine Werte.

## Inhalt

1. [Überblick: Wie ResDesk läuft](#1-überblick-wie-resdesk-läuft)
2. [Verwaltung im Browser](#2-verwaltung-im-browser)
3. [Auf den Server zugreifen](#3-auf-den-server-zugreifen)
4. [Alltag auf dem Server](#4-alltag-auf-dem-server)
5. [Zugangsschutz und Sicherheit](#5-zugangsschutz-und-sicherheit)
6. [Mailversand (Brevo)](#6-mailversand-brevo)
7. [Oracle Cloud](#7-oracle-cloud)
8. [Domain (DuckDNS)](#8-domain-duckdns)
9. [Backups und Wiederherstellung](#9-backups-und-wiederherstellung)
10. [Neuaufbau nach einem Ausfall](#10-neuaufbau-nach-einem-ausfall)
11. [Fehlersuche](#11-fehlersuche)
12. [Regelmäßige Aufgaben](#12-regelmäßige-aufgaben)

---

## 1. Überblick: Wie ResDesk läuft

```
Browser ──HTTPS──▶ Caddy (Zertifikat, HSTS, Basic-Auth) ──▶ ResDesk-App ──▶ PostgreSQL
                      ▲                                          │
                 fail2ban (sperrt IPs                       Mail über Brevo (SMTP)
                 mit vielen Fehlversuchen)
```

Alles läuft in **Docker Compose** auf einer **Oracle-Cloud-VM** (Always Free, Ubuntu). Die Dienste:

| Dienst | Aufgabe |
|---|---|
| `caddy` | HTTPS-Zertifikat, Zugangsschutz (Basic-Auth), Zugriffslog für fail2ban |
| `app` | ResDesk (Backend + die Web-Oberfläche) |
| `db` | PostgreSQL (alle Daten im Docker-Volume `pgdata`) |
| `backup` | tägliche Datenbanksicherung nach `~/ResDesk/backups` |

Außerhalb von Docker laufen **fail2ban** (Sperren), ein **Cron-Job** (Kopie der Sicherung in den
Oracle-Bucket) und `unattended-upgrades` (automatische Sicherheitsupdates).

**Zwei Hürden für Benutzer:** erst Basic-Auth (Benutzer und Passwort, für alle gleich), dann die
ResDesk-Anmeldung (Mail-Code oder eigenes Passwort, nur für freigeschaltete Personen).

**Wo liegt was?**

| Was | Wo |
|---|---|
| Code, Konfiguration, Anleitungen | GitHub (`main`), auf dem Server in `~/ResDesk` |
| Geheimnisse (`.env`) | nur auf dem Server und im **Passwortmanager** |
| Datenbank | Docker-Volume `pgdata` auf dem Server; tägliche Sicherung in `~/ResDesk/backups` und im Oracle-Bucket |

---

## 2. Verwaltung im Browser

Wer **Admin** ist, sieht im Menü den Punkt **Admin**. Er enthält vier Bereiche.
Das erste Admin-Konto muss per Kommandozeile gesetzt werden (siehe [Abschnitt 4](#mitglieder-per-kommandozeile)).

### Mitglieder

![Verwaltung: Mitglieder](screenshots/admin-mitglieder.png)

Hier legst du fest, **wer ResDesk nutzen darf**. Nur eingetragene Adressen bekommen einen Login-Code.

- **Freischalten:** Name und Firmen-E-Mail eintragen, bei Bedarf **Admin** anhaken, **Freischalten** klicken.
  Die Person kann sich sofort anmelden.
- **Name ändern:** direkt in der Tabelle im Feld ändern.
- **Admin-Recht:** Häkchen in der Spalte *Admin* setzen oder entfernen.
- **Passwort zurücksetzen:** Wenn jemand sein Passwort vergessen hat. Die Person wird überall abgemeldet und
  meldet sich danach per Code an. (Die Spalte *Passwort* zeigt, ob jemand eines gesetzt hat.)
- **Entfernen:** Löscht die Person **mit allen Buchungen und Sitzungen**. Das ist endgültig.
- Die Spalte *Kommende Plätze* zeigt, wie viele Buchungen die Person noch hat.

> Die Basic-Auth-Zugangsdaten (Benutzername/Passwort der ersten Hürde) gibst du den Personen **separat** weiter,
> nicht über ResDesk.

### Plätze & Räume

![Verwaltung: Plätze und Räume](screenshots/admin-plaetze.png)

- **Plätze und Räume anlegen:** ID (z. B. `P9`) und Name (z. B. `Platz 9`) eintragen, Anlegen klicken.
- **Umbenennen:** Namen direkt ändern. **Löschen:** Papierkorb-Symbol (löscht auch die zugehörigen Buchungen).
- **Ausstattung:** Pro Platz Stichworte wie „2 Monitore" oder „Stehtisch" über **+ Ausstattung** ergänzen. Nach
  diesen Begriffen können alle im Grundriss filtern.

### Grundriss

![Grundriss-Editor](screenshots/admin-grundriss.png)

Hier ordnest du Plätze und Räume so an, wie sie im Büro stehen.

- **Anordnen:** Platz anklicken und auf ein freies Feld klicken, oder ziehen. Mit den **Pfeiltasten** lässt sich
  die Auswahl feiner verschieben.
- **Stuhl:** Im Bereich *Auswahl* die **Stuhlseite** (Oben, Unten, Links, Rechts) wählen.
- **Rastergröße:** Mit **Spalten** und **Zeilen** (+/−) das Raster vergrößern oder verkleinern.
- **Speichern:** Änderungen sind erst nach dem Speichern aktiv. Das Abzeichen **Ungespeichert** warnt davor.
  **Verwerfen** nimmt sie zurück.

### Regeln

![Verwaltung: Regeln](screenshots/admin-regeln.png)

| Einstellung | Wirkung |
|---|---|
| **Vorausbuchung** | Wie weit im Voraus gebucht werden darf (7 bis 90 Tage oder unbegrenzt). |
| **Raumbuchungen** | Wie lange der Silent Room höchstens am Stück belegt werden darf (30 Minuten bis 4 Stunden). |
| **Feiertage** | Gesetzliche Feiertage des gewählten Bundeslands sind nicht buchbar. |
| **Check-in** | Wer bis zur eingestellten Uhrzeit (08:00 bis 12:00) nicht eincheckt, verliert den Platz für den Tag und bekommt eine Mail; wer am selben Tag bucht, gilt als eingecheckt. |

Die Buchungszeiten des Silent Rooms (07:00–19:00, Viertelstundenraster) stehen im Code (`src/config.ts`) und
lassen sich nur dort ändern.

### Auslastung

![Verwaltung: Auslastung](screenshots/admin-auslastung.png)

Auslastung nach Wochentag, pro Kalenderwoche und pro Platz, dazu Raumstunden und Freigaben. Es sind
**nur Zählungen, ohne Personen**. Mit dem Zeitraum-Filter wählst du den Bereich, **Tabelle** zeigt die Zahlen.

---

## 3. Auf den Server zugreifen

Du brauchst den **privaten SSH-Schlüssel** (`.key`-Datei, beim Anlegen der Oracle-Instanz erzeugt) und die
**öffentliche IP** der VM (Oracle-Konsole → Compute → Instances).

```bash
chmod 600 /pfad/zum/schluessel.key          # einmalig
ssh -i /pfad/zum/schluessel.key ubuntu@<öffentliche-IP>
cd ~/ResDesk
```

Der Schlüssel gehört in deinen Passwortmanager bzw. an einen sicheren Ort. **Ohne ihn kommst du nicht auf
den Server.**

---

## 4. Alltag auf dem Server

Alle Befehle im Ordner `~/ResDesk`.

### Status und Logs

```bash
docker compose ps                          # laufen alle Dienste? (app, db, caddy, backup)
docker compose logs --tail=50 app          # Meldungen der App (auch Fehler beim Mailversand)
docker compose logs --tail=50 caddy        # Zertifikat, Zugriffe
docker compose logs --tail=20 backup       # Datenbanksicherungen
```

### Update einspielen

```bash
git pull
docker compose up -d --build               # baut neu; dauert auf der kleinen VM einige Minuten
```

Die Datenbankstruktur wird beim Start automatisch aktualisiert.

### Dienste neu starten

```bash
docker compose restart app                 # nur die App
docker compose up -d --force-recreate app  # App neu erzeugen (z. B. nach .env-Änderung)
docker compose restart caddy
sudo reboot                                # ganze VM; danach starten alle Dienste von selbst
```

Nach einer Änderung in der `.env` genügt `docker compose up -d`, die betroffenen Dienste werden dann neu erzeugt.

### Mitglieder per Kommandozeile

```bash
docker compose exec app node server/cli.ts list
docker compose exec app node server/cli.ts add vorname.nachname@firma.de "Vorname Nachname"
docker compose exec app node server/cli.ts admin vorname.nachname@firma.de       # Admin-Recht geben
docker compose exec app node server/cli.ts admin vorname.nachname@firma.de off   # Admin-Recht entziehen
docker compose exec app node server/cli.ts remove vorname.nachname@firma.de      # löscht auch Buchungen
```

Das erste Admin-Konto legst du so an (`add` und dann `admin`). Alle weiteren Mitglieder verwaltest du bequem im Browser.

---

## 5. Zugangsschutz und Sicherheit

### Schutzschichten

1. **Firewall (Oracle):** nur Port 22 (SSH), 80 und 443 offen.
2. **fail2ban:** sperrt IPs nach 8 Fehlversuchen innerhalb von 10 Minuten für 1 Stunde (falsches Basic-Auth-Passwort oder ausgelöste Begrenzung der App).
3. **Caddy:** HTTPS, HSTS und Basic-Auth.
4. **ResDesk-Anmeldung:** Mail-Code oder Passwort, nur für freigeschaltete Mitglieder; Begrenzung pro IP und höchstens 5 Code-Mails pro Adresse und Stunde.
5. **Automatische Sicherheitsupdates** des Betriebssystems (`unattended-upgrades`).

### Basic-Auth-Passwort ändern

Zum Beispiel, wenn jemand das Team verlässt:

```bash
docker run --rm -it caddy:2 caddy hash-password    # neues Passwort eingeben, Hash kopieren
nano .env                                          # BASIC_AUTH_HASH='$2a$14$…' ersetzen (in einfachen Anführungszeichen!)
docker compose up -d --force-recreate caddy
```

Danach das neue Passwort an das Team weitergeben und im Passwortmanager aktualisieren.

### fail2ban bedienen

```bash
sudo fail2ban-client status caddy-resdesk                       # gesperrte IPs und Zähler
sudo fail2ban-client set caddy-resdesk unbanip <IP>             # eine IP entsperren
sudo fail2ban-client set caddy-resdesk unbanip --all            # alle entsperren
sudo tail -n 30 /var/log/fail2ban.log                           # Meldungen von fail2ban
```

Sperren betreffen nur die Webseite (Port 80/443), nie den SSH-Zugang. Sperrst du dich selbst aus, entsperrst du dich per SSH.
Ein Neustart (`sudo systemctl restart fail2ban`) setzt auch die Zähler zurück.

### Weitere Sicherheitshinweise

- **Passwörter und Schlüssel** stehen nur in der `.env` und im Passwortmanager, nie im Git-Repository.
- **Mitarbeitende, die das Unternehmen verlassen:** in der Verwaltung entfernen (und ggf. das Basic-Auth-Passwort ändern).
- **Updates:** den Code regelmäßig aktualisieren (siehe oben); die Betriebssystem-Updates laufen automatisch. Prüfen: `systemctl status unattended-upgrades`.

---

## 6. Mailversand (Brevo)

ResDesk verschickt Login-Codes und Bestätigungen über **Brevo** (SMTP). Zugangsdaten stehen in der `.env`
(`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`).

- **Neuer SMTP-Schlüssel:** In Brevo unter *SMTP & API* neuen Schlüssel erzeugen, in der `.env` bei `SMTP_PASS` eintragen und `docker compose up -d --force-recreate app` ausführen. Wichtig: `SMTP_USER` ist der **SMTP-Login von der Brevo-Seite**, nicht die Konto-Mailadresse.
- **Absender:** `MAIL_FROM` muss eine in Brevo **bestätigte Absenderadresse** enthalten.
- **Zustellung:** Mit einer eigenen Domain und eingerichtetem SPF/DKIM landen Mails seltener im Spam als mit einer Gmail-Adresse als Absender.
- **Gratis-Kontingent:** begrenzt (aktuell etwa 300 Mails pro Tag, in Brevo nachsehen). Für ein Team reicht das.
- **Fehler:** `docker compose logs --tail=30 app` zeigt Meldungen wie `535 Authentication failed` (Login oder Schlüssel falsch).

---

## 7. Oracle Cloud

Die Konsole findest du unter cloud.oracle.com. Linke Menüs und Namen können sich leicht ändern.

### Wichtige Stellen

| Was | Wo in der Konsole |
|---|---|
| VM ansehen, starten, stoppen | **Compute → Instances** |
| Reservierte öffentliche IP | **Networking → IP management → Reserved public IPs** |
| Firewall-Regeln (Ports) | Instanz → Subnetz → **Security → Security List → Ingress Rules** |
| Bucket für Sicherungen | **Storage → Object Storage → Buckets** |
| Snapshot der VM | Instanz → **Boot volume → Backups** |
| Kosten und Budget | **Billing & Cost Management → Cost Analysis / Budgets** |

### Die Instanz

- Shape **VM.Standard.E2.1.Micro** (1 GB RAM, Always Free). Dazu ein **Swap-File von 2 GB** (damit der Docker-Build nicht wegen
  Speichermangel abbricht).
- Ports **22, 80, 443** sind in der Security List geöffnet. Port 22 (SSH) kann auf deine IP eingeschränkt werden. Ändert sich deine IP
  regelmäßig, sperrst du dich dann aus und musst die Regel in der Konsole anpassen.
- **Nicht** mehr als nötig freigeben: nichts anderes als 22/80/443.

### Reservierte öffentliche IP

Die IP der VM ist **reserviert** und ändert sich daher nicht. Sie muss **immer einer Instanz zugewiesen** sein (nicht frei herumliegen,
sonst kann sie Kosten verursachen). Wird eine neue Instanz angelegt: IP über die VNIC-Verwaltung der neuen Instanz zuweisen, dann
bleibt die Domain gültig.

### Free Tier: Fallstricke

- **Idle-Rückforderung:** Oracle kann Always-Free-Instanzen mit dauerhaft sehr geringer Auslastung zurückfordern. Ein Upgrade auf
  *Pay As You Go* verhindert das. Solange du im Free-Rahmen bleibst, entstehen dabei keine Kosten.
- **Free Trial:** Während der Testphase gelten besondere Grenzen. Prüfe in der Konsole unter *Billing*, welche Phase dein Konto hat und was nach
  Ablauf passiert.
- **Budget-Alarm:** Lege unter *Billing → Budgets* ein Budget mit Alarm ab 1 € an, damit du ungeplante Kosten sofort bemerkst.
- **Konto-Verlust:** Sperrt oder löscht Oracle das **gesamte Konto**, sind auch Bucket und Snapshots weg. Deshalb gehört eine Kopie der Daten
  zusätzlich außerhalb von Oracle gesichert (siehe [Abschnitt 9](#9-backups-und-wiederherstellung)).

---

## 8. Domain (DuckDNS)

ResDesk ist über eine DuckDNS-Subdomain erreichbar (`<deine-subdomain>.duckdns.org`), die auf die **reservierte IP** der VM zeigt.

- Die IP bei DuckDNS (duckdns.org, Feld **current ip**) muss mit der reservierten Oracle-IP übereinstimmen.
- Der DuckDNS-**Token** (oben auf der DuckDNS-Seite) ist geheim; er steht in den Passwortmanager.
- Dasselbe gilt für `APP_URL` und `SITE_ADDRESS` in der `.env`: beide enthalten die Domain.
- Das HTTPS-Zertifikat holt und erneuert Caddy **automatisch** (Let's Encrypt). Es braucht Port 80 und 443 und eine funktionierende Domain.

---

## 9. Backups und Wiederherstellung

### Was gesichert wird

| Ebene | Was | Wie oft | Wo |
|---|---|---|---|
| 1 | Datenbank (SQL-Dump) | täglich um 2 Uhr (Berliner Zeit) | `~/ResDesk/backups` (14 Tage) |
| 2 | Kopie der Dumps | täglich 02:30 (Serverzeit UTC) | Oracle-Bucket `resdesk-backups` (60 Tage) |
| 3 | Snapshot der ganzen VM | von Hand | Oracle (Boot volume backup) |
| 4 | `.env`, rclone-Zugang, Dumps als verschlüsseltes Archiv | von Hand | dein eigener Rechner |

### Sicherung prüfen und von Hand auslösen

```bash
ls -lh ~/ResDesk/backups/                                   # Dateien und Größen (mehrere KB, nicht nur 400 Bytes)
docker compose exec backup sh /ops/backup.sh --once         # sofort sichern
sh ~/ResDesk/ops/backup-offsite.sh                          # sofort in den Bucket kopieren
rclone ls oci:resdesk-backups                               # was liegt im Bucket?
crontab -l                                                  # ist der tägliche Kopier-Job eingetragen?
tail -n 20 ~/backup-offsite.log                             # Protokoll des Kopier-Jobs
```

### Wiederherstellungstest (ohne die echte Datenbank anzufassen)

Mach das ab und zu, damit du weißt, dass es klappt:

```bash
docker compose exec db createdb -U resdesk resdesk_restore
gunzip -c $(ls -t backups/resdesk-*.sql.gz | head -1) | docker compose exec -T db psql -U resdesk -d resdesk_restore -q
docker compose exec db psql -U resdesk -d resdesk_restore -c "select count(*) as mitglieder from members;"
docker compose exec db dropdb -U resdesk resdesk_restore
```

### Echte Wiederherstellung (überschreibt die aktuelle Datenbank!)

```bash
docker compose stop app
gunzip -c backups/<dateiname>.sql.gz | docker compose exec -T db psql -U resdesk -d resdesk
docker compose start app
```

Liegt die Sicherung nur im Bucket, holst du sie vorher: `rclone copy oci:resdesk-backups/<dateiname>.sql.gz ~/ResDesk/backups/`.

### Snapshot der ganzen VM (Boot Volume Backup)

1. **Compute → Instances →** deine Instanz → links **Boot volume** → Namen des Boot Volumes anklicken.
2. **Backups → Create boot volume backup**, Name z. B. `resdesk-<Datum>`, Typ **Full**.
3. Warten, bis der Status **Available** ist. Die VM läuft währenddessen normal weiter.

Im Always-Free-Rahmen sind nur wenige Volume-Backups enthalten (aktuell 5). Alte löschen, bevor du mehr anlegst.
Zurückspielen: Backup → **Create boot volume**, dann beim Anlegen einer neuen Instanz dieses Boot Volume wählen (gleiche
Availability Domain) und die reservierte IP zuweisen.

### Verschlüsseltes Archiv für deinen eigenen Rechner

Auf der VM:

```bash
cd ~
tar czf resdesk-state.tar.gz ResDesk/.env ResDesk/backups .config/rclone/rclone.conf
gpg --symmetric --cipher-algo AES256 resdesk-state.tar.gz      # Passphrase wählen und im Passwortmanager ablegen
rm resdesk-state.tar.gz
```

Auf deinem Rechner herunterladen:

```bash
scp -i /pfad/zum/schluessel.key ubuntu@<öffentliche-IP>:resdesk-state.tar.gz.gpg .
```

Danach die Datei auf der VM löschen. Wiederherstellen: `gpg -d resdesk-state.tar.gz.gpg | tar xz`.

---

## 10. Neuaufbau nach einem Ausfall

Wenn die VM oder das Oracle-Konto weg ist. Rechne mit etwa einer Stunde.

**Was du brauchst:** Zugang zu GitHub, ein Oracle-Konto (neu oder altes), die **`.env`** (aus Passwortmanager oder dem
verschlüsselten Archiv) und eine **Datenbanksicherung** (Bucket oder Archiv).

1. **Neue VM anlegen** (Ubuntu 24.04, Micro oder A1) und in der Security List Port 22, 80, 443 öffnen.
2. **Reservierte IP** der neuen Instanz zuweisen (bei einem neuen Konto: neue IP reservieren) und die **DuckDNS-Adresse** darauf zeigen lassen.
3. **Server vorbereiten** (per SSH):
   ```bash
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   sudo apt-get update && sudo apt-get -y upgrade
   sudo apt-get install -y fail2ban unattended-upgrades git
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER        # danach ab- und wieder anmelden
   ```
4. **Code holen:** `git clone https://github.com/lucam06/ResDesk.git && cd ResDesk && git checkout main`
5. **`.env` einspielen** (aus Archiv oder Passwortmanager). Bei Abweichungen (neue Domain) `APP_URL` und `SITE_ADDRESS` anpassen.
6. **Starten:** `docker compose up -d --build`
7. **Daten zurückspielen:** Dump bereitlegen (Bucket: `rclone copy …`, Archiv: auspacken) und wie unter „Echte Wiederherstellung" einspielen.
8. **fail2ban einrichten:**
   ```bash
   sudo cp ops/fail2ban/caddy-resdesk.conf /etc/fail2ban/filter.d/
   sudo cp ops/fail2ban/jail.local /etc/fail2ban/jail.d/caddy-resdesk.local
   sudo systemctl restart fail2ban
   ```
9. **Offsite-Kopie wieder einrichten:** rclone installieren und `rclone config` (oder die gesicherte `rclone.conf` zurückkopieren), dann den Cron-Eintrag setzen:
   `(crontab -l 2>/dev/null; echo '30 2 * * * sh $HOME/ResDesk/ops/backup-offsite.sh >> $HOME/backup-offsite.log 2>&1') | crontab -`
10. **Testen:** Seite aufrufen, Basic-Auth, Anmeldung per Code, eine Buchung anlegen und stornieren.

---

## 11. Fehlersuche

| Beschwerde | Mögliche Ursache und Lösung |
|---|---|
| Seite lädt nicht | `docker compose ps` prüfen. Läuft `caddy`? Zeigt DuckDNS auf die richtige IP? Port 80/443 in der Security List offen? Eigene IP von fail2ban gesperrt (`fail2ban-client status caddy-resdesk`)? |
| Zertifikatsfehler | `docker compose logs --tail=50 caddy`. Zeigt die Domain auf die VM? Ports 80/443 erreichbar? |
| Keine Login-Mails | `docker compose logs --tail=30 app`. `535 Authentication failed`: SMTP-Zugang prüfen (Abschnitt 6). Sonst Spam-Ordner, Brevo-Absender bestätigt? |
| Basic-Auth-Fenster kommt immer wieder | Passwort falsch oder die IP wurde gesperrt. Mit `unbanip` freigeben. |
| „Zu viele Versuche" bei Mitarbeitenden | Normale Begrenzung; nach ein paar Minuten geht es wieder. Pro Adresse sind es höchstens 5 Codes pro Stunde. |
| Build bricht ab („Killed") | Zu wenig Speicher. Prüfen, ob das Swap-File aktiv ist (`free -h`), dann erneut bauen. |
| Platz „belegt", obwohl niemand da ist | Check-in aktiv? Dann werden Plätze nach der Frist freigegeben. Sonst die Buchung in *Meine Buchungen* oder in der Verwaltung klären. |
| Datenbank kaputt oder Daten weg | Wiederherstellung aus der letzten Sicherung (Abschnitt 9). |
| VM nach Neustart ohne Dienste | `cd ~/ResDesk && docker compose up -d`; prüfen, ob Docker beim Start läuft (`systemctl status docker`). |

---

## 12. Regelmäßige Aufgaben

**Monatlich**
- [ ] `docker compose ps` und `df -h`: Läuft alles, ist noch Speicherplatz frei?
- [ ] Im Bucket prüfen, dass neue Sicherungen ankommen (`rclone ls oci:resdesk-backups`).
- [ ] Update einspielen (`git pull && docker compose up -d --build`).
- [ ] Mitgliederliste in der Verwaltung prüfen (Ausgeschiedene entfernen).
- [ ] Oracle: Kosten unter *Cost Analysis* ansehen (sollten 0 € sein).
- [ ] Neues Boot-Volume-Backup anlegen, ein altes löschen.

**Quartalsweise**
- [ ] Wiederherstellungstest durchführen (Abschnitt 9).
- [ ] Verschlüsseltes Archiv für den eigenen Rechner neu erzeugen und herunterladen.
- [ ] Basic-Auth-Passwort rotieren, falls sich im Team etwas geändert hat.

**Bei Bedarf**
- [ ] Neue Plätze, Räume oder Regeln in der Verwaltung anpassen.
- [ ] Neue Mitglieder freischalten und ihnen den Zugang zur Seite (Basic-Auth) und die [Anleitung für Mitarbeitende](anleitung-mitarbeitende.md) geben.

Weitere technische Details (Entwicklung, Tests, Datenbankänderungen) stehen in der [README](../README.md).
