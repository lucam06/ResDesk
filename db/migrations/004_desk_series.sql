-- ResDesk – regelmäßige Platzbuchungen (Serien)
-- Eine Serie fasst ihre Einzelbuchungen zusammen, damit man sie gemeinsam ändern
-- oder stornieren kann. Einzelne Termine lassen sich weiterhin separat stornieren.

create table desk_series (
  id           int generated always as identity primary key,
  member_email text        not null references members (email) on delete cascade on update cascade,
  desk_id      text        not null references desks (id) on delete cascade,
  weekdays     int[]       not null check (weekdays <@ array[1, 2, 3, 4, 5] and cardinality(weekdays) > 0),
  until        date        not null,
  created_at   timestamptz not null default now()
);

create index desk_series_member_idx on desk_series (member_email);

alter table desk_bookings
  add column series_id int references desk_series (id) on delete set null;

create index desk_bookings_series_idx on desk_bookings (series_id);
