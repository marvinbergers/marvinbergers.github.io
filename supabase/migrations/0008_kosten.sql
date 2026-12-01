-- Stufe 2: Kosten. Alle Familienmitglieder lesen; schreiben nur, wer in erlaubte_nutzer.kosten = 'bearbeiten' hat.
-- Parteien heißen intern wir / eltern / gemeinsam; Anzeigenamen stehen in kosten_einstellungen.

alter table erlaubte_nutzer add column kosten text not null default 'lesen' check (kosten in ('lesen', 'bearbeiten'));

create function darf_kosten_bearbeiten() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from erlaubte_nutzer where lower(email) = lower(auth.jwt()->>'email') and kosten = 'bearbeiten')
$$;
revoke all on function darf_kosten_bearbeiten() from public;
grant execute on function darf_kosten_bearbeiten() to authenticated;

create table kosten_gewerke (
  id uuid primary key default gen_random_uuid(),
  bereich text not null check (bereich in ('Rohbau','Ausbau','Technik','Ausstattung','Nebenkosten','Erwerb')),
  name text not null, din276 text, eigenleistung boolean not null default false,
  budget_wir numeric not null default 0, budget_eltern numeric not null default 0, budget_gemeinsam numeric not null default 0,
  notiz text, sortierung int not null default 0, extern_id text unique,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);

create table kosten_angebote (
  id uuid primary key default gen_random_uuid(),
  datum date, firma text not null default '', gegenstand text not null default '',
  gewerk_id uuid references kosten_gewerke(id),
  partei text not null default 'gemeinsam' check (partei in ('wir','eltern','gemeinsam')),
  betrag numeric not null default 0, lohnanteil numeric,
  status text not null default 'Angebot'
    check (status in ('Angebot','Vergleichsangebot','beauftragt','Nachtrag offen','Nachtrag beauftragt','abgelehnt')),
  geprueft boolean not null default false, dokument_key text, dokument_name text, notiz text, extern_id text unique,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);

create table kosten_belege (
  id uuid primary key default gen_random_uuid(),
  datum date, firma text not null default '',
  art text not null default 'Rechnung' check (art in ('Rechnung','Abschlag','Schlussrechnung','Bon','Gutschrift')),
  gegenstand text not null default '', gewerk_id uuid references kosten_gewerke(id),
  partei text not null default 'gemeinsam' check (partei in ('wir','eltern','gemeinsam')),
  betrag numeric not null default 0, lohnanteil numeric, foerderfaehig boolean not null default false,
  bezahlt_von text not null default 'wir' check (bezahlt_von in ('wir','eltern')),
  faellig_am date, skonto_bis date, betrag_skonto numeric, bezahlt_am date,
  geprueft boolean not null default false, angebot_id uuid references kosten_angebote(id),
  dokument_key text, dokument_name text, notiz text, extern_id text unique,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);
create index kosten_belege_gewerk on kosten_belege(gewerk_id);
create index kosten_angebote_gewerk on kosten_angebote(gewerk_id);

create table kosten_einstellungen (schluessel text primary key, wert jsonb,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid);

create table kosten_spartipps (
  id uuid primary key default gen_random_uuid(),
  tipps jsonb not null, modell text,
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid);

do $$ declare t text; begin
  foreach t in array array['kosten_gewerke','kosten_angebote','kosten_belege','kosten_einstellungen','kosten_spartipps'] loop
    execute format('create trigger %1$s_standard before insert or update on %1$s for each row execute function setze_standardfelder()', t);
    execute format('create trigger %1$s_verlauf after insert or update or delete on %1$s for each row execute function protokolliere()', t);
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create policy lesen on %I for select to authenticated using (ist_familie())', t);
    execute format('create policy anlegen on %I for insert to authenticated with check (darf_kosten_bearbeiten())', t);
    execute format('create policy aendern on %I for update to authenticated using (darf_kosten_bearbeiten()) with check (darf_kosten_bearbeiten())', t);
    execute format('create policy loeschen on %I for delete to authenticated using (darf_kosten_bearbeiten())', t);
  end loop;
  foreach t in array array['kosten_gewerke','kosten_angebote','kosten_belege'] loop
    execute format('create view %1$s_aktiv with (security_invoker = true) as select * from %1$s where geloescht_am is null', t);
    execute format('revoke all on %I from anon', t || '_aktiv');
    execute format('grant select on %I to authenticated', t || '_aktiv');
  end loop;
end $$;

-- Spartipps schreibt nur die Edge Function (mit dem Token eines Bearbeiters); ändern ist nicht vorgesehen.
revoke update, delete on kosten_spartipps from authenticated;

-- Grundeinstellungen (ohne Beträge – die kommen aus dem Import oder der App).
insert into kosten_einstellungen(schluessel, wert) values
  ('name_wir', '"Wir"'), ('name_eltern', '"Eltern"'),
  ('budget_gesamt', '0'), ('topf_wir', '0'), ('topf_eltern', '0'), ('topf_erwerb', '0'),
  ('flaeche_wir', '1'), ('flaeche_eltern', '1'),
  ('ampel_gelb', '1'), ('ampel_rot', '1.1'), ('verpflichtung_eltern', '0');
