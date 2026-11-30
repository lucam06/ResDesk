-- ResDesk – persönliches Kalender-Abo (webcal)
-- Der Schlüssel steht in der Abo-Adresse und gewährt nur Lesezugriff auf die eigenen Buchungen.
-- Er wird im Klartext gespeichert, damit die Adresse in den Einstellungen erneut angezeigt werden
-- kann; neu erzeugen macht die alte Adresse ungültig.

alter table members
  add column calendar_token text unique;
