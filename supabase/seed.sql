-- ResDesk – Stammdaten
-- Nach schema.sql im SQL Editor ausführen. Namen nach Bedarf anpassen.

insert into public.desks (id, name, sort_order) values
  ('P1', 'Platz 1', 1),
  ('P2', 'Platz 2', 2),
  ('P3', 'Platz 3', 3),
  ('P4', 'Platz 4', 4),
  ('P5', 'Platz 5', 5),
  ('P6', 'Platz 6', 6),
  ('P7', 'Platz 7', 7),
  ('P8', 'Platz 8', 8);

insert into public.rooms (id, name) values
  ('silent', 'Silent Room');

-- Mitglieder: E-Mail immer kleingeschrieben eintragen.
-- Jede Person zusätzlich unter Authentication → Users → "Invite user" einladen.
insert into public.members (email, display_name) values
  ('vorname.nachname@example.com', 'Vorname Nachname');
