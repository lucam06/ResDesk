-- ResDesk – Grundschema
-- Wird beim Start der App automatisch ausgeführt (server/migrate.ts).

create extension if not exists btree_gist;

-- Wer darf ResDesk benutzen? Pflege über: node server/cli.ts
create table members (
  email        text primary key check (email = lower(email)),
  display_name text not null
);

-- Arbeitsplätze: ganztägig buchbar
create table desks (
  id         text primary key,
  name       text not null,
  sort_order int  not null default 0
);

-- Räume: viertelstundenweise buchbar
create table rooms (
  id   text primary key,
  name text not null
);

create table desk_bookings (
  id           int generated always as identity primary key,
  desk_id      text        not null references desks (id) on delete cascade,
  day          date        not null,
  member_email text        not null references members (email) on delete cascade on update cascade,
  created_at   timestamptz not null default now(),
  constraint desk_already_booked       unique (desk_id, day),
  constraint one_desk_per_person_a_day unique (member_email, day)
);

create table room_bookings (
  id           int generated always as identity primary key,
  room_id      text        not null references rooms (id) on delete cascade,
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  member_email text        not null references members (email) on delete cascade on update cascade,
  created_at   timestamptz not null default now(),
  constraint room_valid_range check (ends_at > starts_at),
  -- Start und Ende auf volle Viertelstunden (900 s)
  constraint room_quarter_hours check (
    extract(epoch from starts_at)::bigint % 900 = 0
    and extract(epoch from ends_at)::bigint % 900 = 0
  ),
  -- Keine überlappenden Buchungen im selben Raum
  constraint room_no_overlap exclude using gist (
    room_id with =,
    tstzrange(starts_at, ends_at) with &&
  )
);

create index room_bookings_starts_at_idx on room_bookings (starts_at);

-- Login: Einmal-Codes (nur als Hash gespeichert), höchstens einer pro Person
create table login_codes (
  email      text primary key references members (email) on delete cascade on update cascade,
  code_hash  text        not null,
  expires_at timestamptz not null,
  attempts   int         not null default 0,
  created_at timestamptz not null default now()
);

-- Login: Sitzungen (Token nur als Hash gespeichert)
create table sessions (
  token_hash text primary key,
  email      text        not null references members (email) on delete cascade on update cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index sessions_email_idx on sessions (email);
