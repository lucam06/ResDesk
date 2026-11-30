-- ResDesk – Datensparsamkeit: alte Buchungen automatisch löschen
-- Voraussetzung: Supabase-Dashboard → Integrations → Cron aktivieren (pg_cron).
-- Danach einmalig im SQL Editor ausführen. Läuft täglich um 03:00 UTC.

select cron.schedule(
  'resdesk-cleanup',
  '0 3 * * *',
  $$
    delete from public.desk_bookings where day < current_date - 30;
    delete from public.room_bookings where ends_at < now() - interval '30 days';
  $$
);
