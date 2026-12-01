-- ResDesk – Einstellungen und Rollen der Mitglieder

alter table members
  -- Darf Mitglieder, Plätze und Räume im Browser verwalten. Erstes Admin-Konto per CLI:
  --   node server/cli.ts admin vorname.nachname@firma.de
  add column is_admin            boolean not null default false,
  -- Lieblingsplatz für die Ein-Klick-Buchung
  add column favorite_desk       text references desks (id) on delete set null,
  -- Buchungsbestätigung per E-Mail (mit Kalenderdatei)
  add column email_confirmations boolean not null default false;
