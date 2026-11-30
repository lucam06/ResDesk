-- ResDesk – Datenbankschema für Supabase
-- Einmalig im Supabase-Dashboard unter "SQL Editor" ausführen.

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------

-- Wer darf ResDesk benutzen? (Pflege per Dashboard → Table Editor)
create table public.members (
  email        text primary key check (email = lower(email)),
  display_name text not null
);

-- Arbeitsplätze: ganztägig buchbar
create table public.desks (
  id         text primary key,
  name       text not null,
  sort_order int  not null default 0
);

-- Räume: viertelstundenweise buchbar
create table public.rooms (
  id   text primary key,
  name text not null
);

create table public.desk_bookings (
  id         bigint generated always as identity primary key,
  desk_id    text        not null references public.desks (id) on delete cascade,
  day        date        not null,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  user_name  text        not null,
  created_at timestamptz not null default now(),
  constraint desk_already_booked       unique (desk_id, day),
  constraint one_desk_per_person_a_day unique (user_id, day)
);

create table public.room_bookings (
  id         bigint generated always as identity primary key,
  room_id    text        not null references public.rooms (id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  user_id    uuid        not null references auth.users (id) on delete cascade,
  user_name  text        not null,
  created_at timestamptz not null default now(),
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

create index room_bookings_starts_at_idx on public.room_bookings (starts_at);

-- ---------------------------------------------------------------------------
-- Hilfsfunktionen
-- ---------------------------------------------------------------------------

-- Ist der eingeloggte Nutzer in der Mitgliederliste?
create function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members
    where email = lower(auth.jwt() ->> 'email')
  );
$$;

-- Setzt bei jeder Buchung Nutzer-ID und Anzeigenamen serverseitig,
-- damit niemand im Namen anderer buchen kann.
create function public.set_booking_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select m.display_name into v_name
  from public.members m
  where m.email = lower(auth.jwt() ->> 'email');

  if v_name is null then
    raise exception 'Kein Mitglied von ResDesk' using errcode = '42501';
  end if;

  new.user_id   := auth.uid();
  new.user_name := v_name;
  return new;
end;
$$;

create trigger desk_bookings_set_user
  before insert on public.desk_bookings
  for each row execute function public.set_booking_user();

create trigger room_bookings_set_user
  before insert on public.room_bookings
  for each row execute function public.set_booking_user();

-- ---------------------------------------------------------------------------
-- Row Level Security: ohne Mitgliedschaft sieht man nichts
-- ---------------------------------------------------------------------------

alter table public.members       enable row level security;
alter table public.desks         enable row level security;
alter table public.rooms         enable row level security;
alter table public.desk_bookings enable row level security;
alter table public.room_bookings enable row level security;

create policy "Mitglieder sehen Mitglieder" on public.members
  for select to authenticated using (public.is_member());

create policy "Mitglieder sehen Plätze" on public.desks
  for select to authenticated using (public.is_member());

create policy "Mitglieder sehen Räume" on public.rooms
  for select to authenticated using (public.is_member());

-- Platzbuchungen
create policy "Mitglieder sehen Platzbuchungen" on public.desk_bookings
  for select to authenticated using (public.is_member());

create policy "Mitglieder buchen Plätze ab heute" on public.desk_bookings
  for insert to authenticated
  with check (
    public.is_member()
    and user_id = auth.uid()
    and day >= (now() at time zone 'Europe/Berlin')::date
  );

create policy "Eigene Platzbuchung stornieren" on public.desk_bookings
  for delete to authenticated using (user_id = auth.uid());

-- Raumbuchungen
create policy "Mitglieder sehen Raumbuchungen" on public.room_bookings
  for select to authenticated using (public.is_member());

create policy "Mitglieder buchen Räume in der Zukunft" on public.room_bookings
  for insert to authenticated
  with check (
    public.is_member()
    and user_id = auth.uid()
    and ends_at > now()
  );

create policy "Eigene Raumbuchung stornieren" on public.room_bookings
  for delete to authenticated using (user_id = auth.uid());
