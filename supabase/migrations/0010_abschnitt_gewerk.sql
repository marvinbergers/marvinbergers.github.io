-- Tagebuch: optional ein Gewerk je Eintrag (Arbeiten, Lieferung, Problem / Absprache).
alter table tag_abschnitte add column gewerk_id uuid references gewerke(id);
drop view tag_abschnitte_aktiv;
create view tag_abschnitte_aktiv with (security_invoker = true) as select * from tag_abschnitte where geloescht_am is null;
revoke all on tag_abschnitte_aktiv from anon;
grant select on tag_abschnitte_aktiv to authenticated;
-- PC-Werkzeuge (Secret key) wie in 0009.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant all on tag_abschnitte_aktiv to service_role; end if;
end $$;
