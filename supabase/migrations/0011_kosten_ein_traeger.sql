-- Stufe 5 der Neugestaltung: Kosten mit einem Kostenträger.
-- Ein Budget je Gewerk statt drei Partei-Spalten; die alten Spalten (budget_wir/_eltern/_gemeinsam, partei, bezahlt_von)
-- bleiben unangetastet in der Datenbank, die App liest und schreibt sie nur nicht mehr.
-- Ausbauverpflichtung per Haken: am Gewerk als Vorgabe, am Beleg (null = wie das Gewerk) als Ausnahme.
-- Zuschüsse der Eltern in eigener Tabelle.

alter table kosten_gewerke add column budget numeric not null default 0;
alter table kosten_gewerke add column zur_verpflichtung boolean not null default false;
update kosten_gewerke set budget = budget_wir + budget_eltern + budget_gemeinsam;

alter table kosten_belege add column zur_verpflichtung boolean;
update kosten_belege set zur_verpflichtung = true where partei = 'eltern';
update kosten_belege set zur_verpflichtung = false where partei = 'wir';
-- Wie die alte Rechnung: von den Eltern selbst Bezahltes und der Erwerb zählen nie zur Verpflichtung.
update kosten_belege set zur_verpflichtung = false
  where bezahlt_von = 'eltern' or gewerk_id in (select id from kosten_gewerke where bereich = 'Erwerb');

-- Gemeinsame Belege einmalig zur Prüfung vormerken („zählen sie zur Ausbauverpflichtung?“).
insert into kosten_einstellungen(schluessel, wert)
  select 'verpflichtung_pruefen', coalesce(jsonb_agg(id::text order by datum, id), '[]'::jsonb)
  from kosten_belege where partei = 'gemeinsam' and zur_verpflichtung is null and geloescht_am is null
on conflict (schluessel) do nothing;
insert into kosten_einstellungen(schluessel, wert) values ('zuschuss_moeglich', '0') on conflict (schluessel) do nothing;

-- Sichten neu anlegen, damit sie die neuen Spalten zeigen.
drop view kosten_gewerke_aktiv;
drop view kosten_belege_aktiv;

create table kosten_zuschuesse (
  id uuid primary key default gen_random_uuid(),
  datum date, betrag numeric not null default 0, notiz text,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);

create trigger kosten_zuschuesse_standard before insert or update on kosten_zuschuesse for each row execute function setze_standardfelder();
create trigger kosten_zuschuesse_verlauf after insert or update or delete on kosten_zuschuesse for each row execute function protokolliere();
alter table kosten_zuschuesse enable row level security;
revoke all on kosten_zuschuesse from anon;
grant select, insert, update, delete on kosten_zuschuesse to authenticated;
create policy lesen on kosten_zuschuesse for select to authenticated using (ist_familie());
create policy anlegen on kosten_zuschuesse for insert to authenticated with check (darf_kosten_bearbeiten());
create policy aendern on kosten_zuschuesse for update to authenticated using (darf_kosten_bearbeiten()) with check (darf_kosten_bearbeiten());
create policy loeschen on kosten_zuschuesse for delete to authenticated using (darf_kosten_bearbeiten());

do $$ declare t text; begin
  foreach t in array array['kosten_gewerke','kosten_belege','kosten_zuschuesse'] loop
    execute format('create view %1$s_aktiv with (security_invoker = true) as select * from %1$s where geloescht_am is null', t);
    execute format('revoke all on %I from anon', t || '_aktiv');
    execute format('grant select on %I to authenticated', t || '_aktiv');
  end loop;
  -- PC-Werkzeuge (Secret key): neue Tabelle und Sichten wie in 0009.
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on kosten_zuschuesse, kosten_zuschuesse_aktiv, kosten_gewerke_aktiv, kosten_belege_aktiv to service_role;
  end if;
end $$;
