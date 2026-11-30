-- ResDesk – „Benachrichtigen, wenn frei“
-- Ein Eintrag gilt für einen Tag und einen bestimmten Platz (oder irgendeinen Platz: desk_id null).
-- Er wird nach der ersten Benachrichtigung gelöscht.

create table desk_watches (
  id           int generated always as identity primary key,
  member_email text        not null references members (email) on delete cascade on update cascade,
  day          date        not null,
  desk_id      text        references desks (id) on delete cascade,
  created_at   timestamptz not null default now(),
  constraint one_watch_per_desk_and_day unique nulls not distinct (member_email, day, desk_id)
);

create index desk_watches_day_idx on desk_watches (day);
