#!/bin/sh
# ResDesk – Sicherungen außerhalb der VM ablegen (Oracle Object Storage, per rclone)
#
# Kopiert neue Sicherungen aus ./backups in den Bucket und löscht dort Dateien, die älter als
# OFFSITE_KEEP_DAYS sind. Es wird nur KOPIERT (nie gespiegelt): geht ./backups einmal verloren,
# bleiben die Dateien im Bucket erhalten.
#
# Aufruf (auf dem Server, z. B. per Cron nach der Sicherung um 2 Uhr):
#   sh ops/backup-offsite.sh
# Einrichtung: siehe README, Abschnitt „Backups außerhalb der VM“.
set -eu

DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$DIR/backups}"
REMOTE="${OFFSITE_REMOTE:-oci:resdesk-backups}"
KEEP_DAYS="${OFFSITE_KEEP_DAYS:-60}"

if ! command -v rclone >/dev/null 2>&1; then
  echo "FEHLER: rclone ist nicht installiert (siehe README)." >&2
  exit 1
fi

# Nur Sicherungen der letzten 3 Tage hochladen (ältere sind schon da); --immutable: nichts überschreiben
rclone copy "$BACKUP_DIR" "$REMOTE" --include 'resdesk-*.sql.gz' --max-age 3d --immutable --no-traverse
echo "$(date '+%F %T') Sicherung in $REMOTE kopiert"

# Alte Dateien im Bucket entfernen
rclone delete "$REMOTE" --include 'resdesk-*.sql.gz' --min-age "${KEEP_DAYS}d" -v 2>&1 | sed 's/^/Alte Sicherung gelöscht: /' || true
