#!/bin/sh
# ResDesk – tägliche Datenbanksicherung (läuft im Dienst "backup" aus compose.yaml)
#
# Erstellt beim Start und danach täglich um BACKUP_HOUR Uhr eine komprimierte Sicherung in
# /backups (auf dem Server: ./backups) und löscht Sicherungen, die älter als BACKUP_KEEP_DAYS sind.
# Wiederherstellen: siehe README, Abschnitt „Datensicherung“.
set -eu

BACKUP_DIR="${BACKUP_DIR:-/backups}"
BACKUP_HOUR="${BACKUP_HOUR:-2}"
BACKUP_KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
DB_HOST="${DB_HOST:-db}"
DB_NAME="${DB_NAME:-resdesk}"
DB_USER="${DB_USER:-resdesk}"

mkdir -p "$BACKUP_DIR"

backup() {
  file="$BACKUP_DIR/resdesk-$(date +%Y-%m-%d_%H%M%S).sql.gz"
  # pg_dump komprimiert selbst (keine Pipe – so zählt sein Exit-Code) und schreibt erst in eine
  # temporäre Datei: eine abgebrochene Sicherung sieht nie fertig aus.
  if pg_dump -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" --no-owner --clean --if-exists \
    --compress=gzip:6 --file="$file.tmp"; then
    mv "$file.tmp" "$file"
    echo "$(date '+%F %T') Sicherung erstellt: $(basename "$file") ($(du -h "$file" | cut -f1))"
  else
    rm -f "$file.tmp"
    echo "$(date '+%F %T') FEHLER: Sicherung fehlgeschlagen" >&2
    return 1
  fi
  find "$BACKUP_DIR" -name 'resdesk-*.sql.gz' -mtime +"$BACKUP_KEEP_DAYS" -print -delete \
    | sed 's/^/Alte Sicherung gelöscht: /'
}

# Sekunden bis zur nächsten vollen BACKUP_HOUR (heute oder morgen)
seconds_until_next_run() {
  now=$(date +%s)
  target=$(date -d "today ${BACKUP_HOUR}:00" +%s)
  if [ "$target" -le "$now" ]; then target=$(date -d "tomorrow ${BACKUP_HOUR}:00" +%s); fi
  echo $((target - now))
}

# Nur einmal sichern (z. B. für einen manuellen Lauf): backup.sh --once
if [ "${1:-}" = "--once" ]; then
  backup
  exit
fi

backup || true
while true; do
  sleep "$(seconds_until_next_run)"
  backup || true
done
