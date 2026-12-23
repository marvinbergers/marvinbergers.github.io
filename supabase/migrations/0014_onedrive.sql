-- OneDrive-Abgleich: Merkliste der Dateien und Zugang. Beides sieht nur der Server (service_role);
-- die App bekommt den Stand über onedrive_stand().

create table onedrive_dateien (
  id uuid primary key default gen_random_uuid(),
  item_id text unique, dokument_key text unique, sha256 text, name text, ordner text,
  stand text not null check (stand in ('bestand','eingetragen','abgelegt','doppelt','kein_beleg','fehler','pruefen','erledigt')),
  versuche int not null default 0, fehler text, eintrag_tabelle text, eintrag_id uuid, gelesen_am timestamptz,
  angelegt_am timestamptz not null default now());

create table onedrive_zugang (
  id int primary key default 1 check (id = 1),
  client_id text not null, refresh_token text not null, -- mit AES-GCM verschlüsselt, Schlüssel nur als Secret der Funktion
  start_am timestamptz, lauf_seit timestamptz, letzter_lauf timestamptz, fehler text);

do $$ declare t text; begin
  foreach t in array array['onedrive_dateien','onedrive_zugang'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;

-- Sperre: höchstens ein Lauf gleichzeitig; ein abgebrochener gibt nach 5 Minuten frei.
create function onedrive_sperre() returns setof onedrive_zugang language sql security definer set search_path = public as $$
  update onedrive_zugang set lauf_seit = now()
  where id = 1 and (lauf_seit is null or lauf_seit < now() - interval '5 minutes') returning *
$$;

-- Stand für die App: verbunden, letzter Lauf, Fehler und Dateien, die jemand ansehen muss.
create function onedrive_stand() returns jsonb language sql stable security definer set search_path = public as $$
  select case when not ist_familie() then null else jsonb_build_object(
    'verbunden', exists (select 1 from onedrive_zugang),
    'letzter_lauf', (select letzter_lauf from onedrive_zugang), 'fehler', (select fehler from onedrive_zugang),
    'offen', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'fehler', fehler) order by angelegt_am)
      from onedrive_dateien where stand = 'pruefen'), '[]'::jsonb)) end
$$;

create function onedrive_erledigt(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not darf_kosten_bearbeiten() then raise exception 'nicht erlaubt'; end if;
  update onedrive_dateien set stand = 'erledigt' where id = p_id and stand = 'pruefen';
end $$;

-- Zeitplan: ruft die Funktion auf. Adresse und Kennwort liegen im Supabase Vault (onedrive_einrichten).
create function onedrive_anstossen() returns void language plpgsql security definer set search_path = public as $$
declare u text; k text;
begin
  select decrypted_secret into u from vault.decrypted_secrets where name = 'onedrive_url';
  select decrypted_secret into k from vault.decrypted_secrets where name = 'onedrive_ruf';
  if u is null or k is null or not exists (select 1 from onedrive_zugang) then return; end if;
  perform net.http_post(url := u, body := '{}'::jsonb, timeout_milliseconds := 140000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-abgleich', k));
end $$;

create function onedrive_einrichten(p_url text, p_ruf text) returns void language plpgsql security definer set search_path = public as $$
declare n text; w text; v uuid;
begin
  foreach n in array array['onedrive_url', 'onedrive_ruf'] loop
    w := case n when 'onedrive_url' then p_url else p_ruf end;
    select id into v from vault.secrets where name = n;
    if v is null then perform vault.create_secret(w, n); else perform vault.update_secret(v, w); end if;
  end loop;
end $$;

revoke all on function onedrive_sperre(), onedrive_stand(), onedrive_erledigt(uuid), onedrive_anstossen(), onedrive_einrichten(text, text) from public, anon, authenticated;
grant execute on function onedrive_stand(), onedrive_erledigt(uuid) to authenticated;

-- In der lokalen Test-Datenbank fehlen Rolle und Erweiterungen.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant all on onedrive_dateien, onedrive_zugang to service_role;
    grant execute on function onedrive_sperre(), onedrive_einrichten(text, text) to service_role;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('onedrive-abgleich', '*/15 * * * *', 'select public.onedrive_anstossen()');
  end if;
end $$;
