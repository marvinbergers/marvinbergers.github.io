-- Einkauf für Bring: Bring ruft die Seite von seinen Servern ab, also ohne Anmeldung.
-- Darum nur Titel und Zutaten, unter einem Zufallsschlüssel und für 24 Stunden.
create table bring_freigaben (
  schluessel uuid primary key,
  titel text not null check (length(trim(titel)) between 1 and 200),
  portionen int not null check (portionen between 1 and 20),
  zutaten text[] not null check (cardinality(zutaten) between 1 and 300 and length(array_to_string(zutaten, '')) <= 30000),
  laeuft_ab timestamptz not null default now() + interval '24 hours');

alter table bring_freigaben enable row level security;
revoke all on bring_freigaben from public, anon, authenticated;
-- Nur anlegen, ohne Einfluss auf den Ablauf; lesen geht allein über den Schlüssel.
grant insert (schluessel, titel, portionen, zutaten) on bring_freigaben to authenticated;
create policy anlegen on bring_freigaben for insert to authenticated with check (darf_rezepte());

create function raeume_bring_freigaben() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from bring_freigaben where laeuft_ab < now();
  return null;
end $$;
create trigger bring_freigaben_aufraeumen after insert on bring_freigaben for each statement execute function raeume_bring_freigaben();

create function bring_freigabe(s uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('titel', titel, 'portionen', portionen, 'zutaten', zutaten) from bring_freigaben where schluessel = s and laeuft_ab > now()
$$;
revoke all on function raeume_bring_freigaben(), bring_freigabe(uuid) from public, anon, authenticated;
grant execute on function bring_freigabe(uuid) to anon;
