-- Gewerke-Übersicht: Zeitraum, „fertig“, Aufwand für Eigenleistung, Wochenstunden je Person, Fristen je Gewerk.
-- Außerdem werden die beiden Gewerke-Listen zusammengeführt: kosten_gewerke ist ab jetzt die einzige Liste.
-- Die alte Tabelle gewerke bleibt als Sicherung stehen; ein Trigger schreibt alte IDs (z. B. aus der Foto-Warteschlange
-- oder einer zwischengespeicherten alten App-Version) auf die neue um.

-- 1) Zeitplan-Spalten
alter table kosten_gewerke add column start date;
alter table kosten_gewerke add column ende date;
alter table kosten_gewerke add column fertig_am date;
alter table kosten_gewerke add column aufwand_stunden numeric check (aufwand_stunden is null or aufwand_stunden >= 0);
alter table kosten_gewerke add constraint kosten_gewerke_zeitraum_check check (start is null or ende is null or ende >= start);
alter table personen add column stunden_pro_woche numeric not null default 0 check (stunden_pro_woche >= 0 and stunden_pro_woche <= 168);

-- 2) Fristen
create table kosten_fristen (
  id uuid primary key default gen_random_uuid(),
  gewerk_id uuid not null references kosten_gewerke(id),
  datum date not null, text text not null, erledigt_am date,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);
create index kosten_fristen_gewerk on kosten_fristen(gewerk_id);
create trigger kosten_fristen_standard before insert or update on kosten_fristen for each row execute function setze_standardfelder();
create trigger kosten_fristen_verlauf after insert or update or delete on kosten_fristen for each row execute function protokolliere();
alter table kosten_fristen enable row level security;
revoke all on kosten_fristen from anon;
grant select, insert, update, delete on kosten_fristen to authenticated;
create policy lesen on kosten_fristen for select to authenticated using (ist_familie());
create policy anlegen on kosten_fristen for insert to authenticated with check (darf_kosten_bearbeiten());
create policy aendern on kosten_fristen for update to authenticated using (darf_kosten_bearbeiten()) with check (darf_kosten_bearbeiten());
create policy loeschen on kosten_fristen for delete to authenticated using (darf_kosten_bearbeiten());
create view kosten_fristen_aktiv with (security_invoker = true) as select * from kosten_fristen where geloescht_am is null;
revoke all on kosten_fristen_aktiv from anon;
grant select on kosten_fristen_aktiv to authenticated;

-- 3) Zusammenführung: jedes alte Gewerk bekommt sein Gegenstück in kosten_gewerke
alter table gewerke add column kosten_gewerk_id uuid references kosten_gewerke(id);
update gewerke g set kosten_gewerk_id = (
  select k.id from kosten_gewerke k where lower(k.name) = lower(g.name) and k.geloescht_am is null order by k.sortierung limit 1);
insert into kosten_gewerke(id, bereich, name, din276, eigenleistung, sortierung, geloescht_am)
  select id, case when bereich in ('Rohbau','Ausbau','Technik','Ausstattung','Nebenkosten','Erwerb') then bereich else 'Ausbau' end,
         name, din276, eigenleistung, 1000 + sortierung, geloescht_am
  from gewerke where kosten_gewerk_id is null;
update gewerke set kosten_gewerk_id = id where kosten_gewerk_id is null;

alter table fotos drop constraint fotos_gewerk_id_fkey;
alter table tag_abschnitte drop constraint tag_abschnitte_gewerk_id_fkey;
alter table anwesenheit drop constraint anwesenheit_gewerk_id_fkey;
alter table firmen drop constraint firmen_gewerk_id_fkey;

update fotos x set gewerk_id = g.kosten_gewerk_id from gewerke g where g.id = x.gewerk_id;
update tag_abschnitte x set gewerk_id = g.kosten_gewerk_id from gewerke g where g.id = x.gewerk_id;
update anwesenheit x set gewerk_id = g.kosten_gewerk_id from gewerke g where g.id = x.gewerk_id;
update firmen x set gewerk_id = g.kosten_gewerk_id from gewerke g where g.id = x.gewerk_id;

-- Alte IDs auf neue umschreiben (vor der Fremdschlüssel-Prüfung).
create function gewerk_id_umschreiben() returns trigger language plpgsql security definer set search_path = public as $$
declare neu uuid;
begin
  if new.gewerk_id is not null then
    select kosten_gewerk_id into neu from gewerke where id = new.gewerk_id;
    if neu is not null then new.gewerk_id := neu; end if;
  end if;
  return new;
end $$;
revoke all on function gewerk_id_umschreiben() from public;

do $$ declare t text; begin
  foreach t in array array['fotos','tag_abschnitte','anwesenheit','firmen'] loop
    execute format('alter table %1$I add constraint %1$s_gewerk_id_fkey foreign key (gewerk_id) references kosten_gewerke(id)', t);
    execute format('create trigger %1$s_gewerk_umschreiben before insert or update of gewerk_id on %1$I for each row execute function gewerk_id_umschreiben()', t);
  end loop;
end $$;

-- 4) Sichten neu anlegen, damit sie die neuen Spalten zeigen
drop view kosten_gewerke_aktiv;
create view kosten_gewerke_aktiv with (security_invoker = true) as select * from kosten_gewerke where geloescht_am is null;
revoke all on kosten_gewerke_aktiv from anon;
grant select on kosten_gewerke_aktiv to authenticated;
drop view personen_aktiv;
create view personen_aktiv with (security_invoker = true) as select * from personen where geloescht_am is null;
revoke all on personen_aktiv from anon;
grant select on personen_aktiv to authenticated;

-- PC-Werkzeuge (Secret key) wie in 0009.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on kosten_fristen, kosten_fristen_aktiv, kosten_gewerke_aktiv, personen_aktiv to service_role;
  end if;
end $$;
