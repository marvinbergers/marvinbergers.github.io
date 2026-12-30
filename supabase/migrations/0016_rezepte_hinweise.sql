-- Hinweise der Karten-Erkennung für „Zu prüfen“; nach dem Prüfen leer.
alter table rezepte add column hinweise text[] not null default '{}';
