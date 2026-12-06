-- Gewerk-Status: „optional“ (vielleicht später) und „enthalten“ (steckt in einem anderen Gewerk, z. B. Fassade im Holzbau).
-- Beide zählen in der App nicht in Prognose und Gesamtsumme; optionale stehen in einer eigenen Zeile.
alter table kosten_gewerke add column status text not null default 'eingeplant'
  check (status in ('eingeplant', 'optional', 'enthalten'));
alter table kosten_gewerke add column enthalten_in uuid references kosten_gewerke(id);
alter table kosten_gewerke add constraint kosten_gewerke_enthalten_check
  check ((status = 'enthalten') = (enthalten_in is not null) and enthalten_in is distinct from id);

-- Sicht neu anlegen, damit sie die neuen Spalten zeigt (wie in 0011).
drop view kosten_gewerke_aktiv;
create view kosten_gewerke_aktiv with (security_invoker = true) as select * from kosten_gewerke where geloescht_am is null;
revoke all on kosten_gewerke_aktiv from anon;
grant select on kosten_gewerke_aktiv to authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then grant all on kosten_gewerke_aktiv to service_role; end if;
end $$;
