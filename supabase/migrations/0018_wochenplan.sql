-- Gemeinsamer Wochenplan der Rezepte-App.
create table wochenplan (
  id uuid primary key default gen_random_uuid(),
  datum date not null,
  rezept_id uuid not null references rezepte(id) on delete cascade,
  portionen int not null default 2 check (portionen between 1 and 20),
  erstellt_am timestamptz not null default now());
create index wochenplan_datum on wochenplan(datum);
create index wochenplan_rezept on wochenplan(rezept_id);

alter table wochenplan enable row level security;
revoke all on wochenplan from public, anon, authenticated;
grant select, delete on wochenplan to authenticated;
grant insert (datum, rezept_id, portionen), update (portionen) on wochenplan to authenticated;
create policy koeche on wochenplan for all to authenticated using (darf_rezepte()) with check (darf_rezepte());
