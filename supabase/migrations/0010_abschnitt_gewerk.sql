-- Tagebuch: optional ein Gewerk je Eintrag (Arbeiten, Lieferung, Problem / Absprache).
alter table tag_abschnitte add column gewerk_id uuid references gewerke(id);
drop view tag_abschnitte_aktiv;
create view tag_abschnitte_aktiv with (security_invoker = true) as select * from tag_abschnitte where geloescht_am is null;
grant select on tag_abschnitte_aktiv to authenticated;
