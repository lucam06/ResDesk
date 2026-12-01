-- ResDesk – anonyme Nutzungsdaten für die Auslastungsstatistik
-- Buchungen werden nach 30 Tagen gelöscht (Datensparsamkeit). Damit die Statistik länger
-- zurückreicht, merkt sich der Aufräumjob vorher nur, *dass* ein Platz/Raum genutzt wurde –
-- ohne Person. Diese Daten werden nach gut einem Jahr ebenfalls gelöscht.

create table usage_desk (
  day     date not null,
  desk_id text not null,
  primary key (day, desk_id)
);

create table usage_room (
  day     date not null,
  room_id text not null,
  minutes int  not null,
  primary key (day, room_id)
);
