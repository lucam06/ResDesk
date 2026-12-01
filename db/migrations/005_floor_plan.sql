-- ResDesk – Grundriss in der Datenbank (im Browser unter Admin → Grundriss bearbeitbar)
-- Raster aus Spalten × Zeilen; Plätze belegen ein Feld, Räume ein Feld × plan_span Zeilen.
-- Plätze/Räume ohne Position erscheinen nicht im Grundriss.

alter table desks
  add column plan_col int check (plan_col between 1 and 12),
  add column plan_row int check (plan_row between 1 and 30),
  add column chair    text not null default 'top' check (chair in ('top', 'bottom', 'left', 'right'));

alter table rooms
  add column plan_col  int check (plan_col between 1 and 12),
  add column plan_row  int check (plan_row between 1 and 30),
  add column plan_span int not null default 2 check (plan_span between 1 and 6);

-- Allgemeine Einstellungen (Schlüssel → JSON)
create table settings (
  key   text primary key,
  value jsonb not null
);

insert into settings (key, value) values ('floor_plan', '{"cols": 3, "rows": 5}');

-- Bisheriges Layout übernehmen: Raum links, zwei Tischreihen, Zeile 3 ist der Gang
update desks set plan_col = v.col, plan_row = v.row, chair = v.chair
from (values
  ('P1', 2, 1, 'top'), ('P2', 2, 2, 'bottom'), ('P3', 3, 1, 'top'), ('P4', 3, 2, 'bottom'),
  ('P5', 2, 4, 'top'), ('P7', 2, 5, 'bottom'), ('P6', 3, 4, 'top'), ('P8', 3, 5, 'bottom')
) as v (id, col, row, chair)
where desks.id = v.id;

update rooms set plan_col = 1, plan_row = 1, plan_span = 2 where id = 'silent';
