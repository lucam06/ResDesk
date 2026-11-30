-- ResDesk – Check-in: Plätze ohne Check-in werden zur eingestellten Uhrzeit freigegeben

alter table desk_bookings
  add column checked_in_at timestamptz;

-- Freigaben wegen Nichterscheinens, nur für die Auslastungsstatistik (ohne Personenbezug)
create table desk_releases (
  id          int generated always as identity primary key,
  desk_id     text        not null,
  day         date        not null,
  released_at timestamptz not null default now()
);

create index desk_releases_day_idx on desk_releases (day);
