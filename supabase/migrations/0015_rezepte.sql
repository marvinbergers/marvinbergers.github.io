-- Rezepte-App: eigene Freigabeliste, denn das Bautagebuch hat mehr Nutzer.
-- Bewusst ohne Verlauf (aenderungen): den kann die ganze Familie lesen.
create table rezepte_nutzer (email text primary key, name text not null);

create function darf_rezepte() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from rezepte_nutzer where lower(email) = lower(auth.jwt()->>'email'))
$$;

create table rezepte (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (length(trim(titel)) between 1 and 200),
  untertitel text not null default '',
  quelle text not null default 'eigen' check (quelle in ('hellofresh', 'link', 'eigen')),
  quell_link text check (quell_link is null or quell_link ~* '^https?://'),
  portionen int not null default 2 check (portionen between 1 and 20),
  dauer_min int check (dauer_min between 1 and 2880),
  schwierigkeit int check (schwierigkeit between 1 and 3),
  schlagworte text[] not null default '{}',
  -- [{ name, einheit, vorrat, mengen: { "2": 250, "4": 500 } }]; je gedruckter Portionszahl ein Wert, Spanne als [von, bis]
  zutaten jsonb not null default '[]' check (jsonb_typeof(zutaten) = 'array'),
  -- [{ text }]
  schritte jsonb not null default '[]' check (jsonb_typeof(schritte) = 'array'),
  bild text, karte_vorn text, karte_hinten text, -- Pfade im privaten Speicher „rezepte“
  status text not null default 'fertig' check (status in ('pruefen', 'fertig')),
  erstellt_am timestamptz, erstellt_von uuid, geaendert_am timestamptz, geaendert_von uuid, geloescht_am timestamptz);

create table rezept_bewertungen (
  rezept_id uuid not null references rezepte(id) on delete cascade,
  nutzer_id uuid not null default auth.uid(),
  name text, favorit boolean not null default false, sterne int check (sterne between 1 and 5),
  primary key (rezept_id, nutzer_id));

create table rezept_notizen (
  id uuid primary key default gen_random_uuid(),
  rezept_id uuid not null references rezepte(id) on delete cascade,
  name text, text text not null check (length(trim(text)) between 1 and 2000),
  erstellt_am timestamptz not null default now());
create index rezept_notizen_rezept on rezept_notizen(rezept_id);

-- Der Name kommt immer aus der Freigabeliste, nie aus der App.
create function setze_rezept_name() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.name := (select name from rezepte_nutzer where lower(email) = lower(auth.jwt()->>'email'));
  return new;
end $$;
create trigger rezepte_standard before insert or update on rezepte for each row execute function setze_standardfelder();
create trigger rezept_bewertungen_name before insert or update on rezept_bewertungen for each row execute function setze_rezept_name();
create trigger rezept_notizen_name before insert on rezept_notizen for each row execute function setze_rezept_name();

revoke all on function darf_rezepte(), setze_rezept_name() from public, anon, authenticated;
grant execute on function darf_rezepte() to authenticated;

do $$ declare t text; begin
  foreach t in array array['rezepte_nutzer', 'rezepte', 'rezept_bewertungen', 'rezept_notizen'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
    execute format('grant select on %I to authenticated', t);
    execute format('create policy lesen on %I for select to authenticated using (darf_rezepte())', t);
  end loop;
end $$;
-- Endgültig löschen geht in der App nicht, nur Papierkorb (geloescht_am).
grant insert, update on rezepte to authenticated;
create policy anlegen on rezepte for insert to authenticated with check (darf_rezepte());
create policy aendern on rezepte for update to authenticated using (darf_rezepte()) with check (darf_rezepte());
-- Bewerten nur für sich selbst.
grant insert, update on rezept_bewertungen to authenticated;
create policy anlegen on rezept_bewertungen for insert to authenticated with check (darf_rezepte() and nutzer_id = auth.uid());
create policy aendern on rezept_bewertungen for update to authenticated
  using (darf_rezepte() and nutzer_id = auth.uid()) with check (darf_rezepte() and nutzer_id = auth.uid());
-- Notizen sind gemeinsam: beide dürfen anlegen und löschen, nicht umschreiben.
grant insert, delete on rezept_notizen to authenticated;
create policy anlegen on rezept_notizen for insert to authenticated with check (darf_rezepte());
create policy loeschen on rezept_notizen for delete to authenticated using (darf_rezepte());

-- Privater Fotospeicher. In der lokalen Test-Datenbank gibt es das Schema storage nicht.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
      values ('rezepte', 'rezepte', false, 10485760, array['image/jpeg']) on conflict (id) do nothing;
    create policy rezepte_fotos on storage.objects for all to authenticated
      using (bucket_id = 'rezepte' and public.darf_rezepte()) with check (bucket_id = 'rezepte' and public.darf_rezepte());
  end if;
end $$;
