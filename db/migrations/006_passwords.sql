-- ResDesk – optionale Anmeldung per Passwort (zusätzlich zum Einmal-Code)
-- Passwörter werden nur als scrypt-Hash gespeichert (Format: scrypt$N$r$p$salt$hash).

alter table members
  add column password_hash      text,
  -- Schutz gegen Durchprobieren: nach zu vielen Fehlversuchen kurz gesperrt
  add column failed_logins      int not null default 0,
  add column login_locked_until timestamptz;
