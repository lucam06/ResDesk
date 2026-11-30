-- ResDesk – Plätze und Räume der Abteilung
-- Änderungen später als neue Migration (003_…sql) anlegen, diese Datei nicht mehr ändern.

insert into desks (id, name, sort_order) values
  ('P1', 'Platz 1', 1),
  ('P2', 'Platz 2', 2),
  ('P3', 'Platz 3', 3),
  ('P4', 'Platz 4', 4),
  ('P5', 'Platz 5', 5),
  ('P6', 'Platz 6', 6),
  ('P7', 'Platz 7', 7),
  ('P8', 'Platz 8', 8);

insert into rooms (id, name) values
  ('silent', 'Silent Room');
