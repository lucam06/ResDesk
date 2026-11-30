-- ResDesk – Ausstattung pro Platz (z. B. „2 Monitore“, „Stehtisch“), als freie Schlagworte

alter table desks
  add column equipment text[] not null default '{}';
