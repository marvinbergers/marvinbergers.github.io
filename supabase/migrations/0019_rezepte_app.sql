-- Rezepte-App: Änderungen sofort auf dem anderen Gerät, Nachtragen nach einem Funkloch, Timer-Nachricht.

-- Die App vergibt die Nummer selbst. So entsteht beim erneuten Senden nach einem Funkloch nichts doppelt.
grant insert (id) on wochenplan to authenticated;

-- Live-Übertragung; wer lesen darf, regeln weiter die Regeln der Tabellen.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table rezepte, rezept_bewertungen, rezept_notizen, wochenplan;
  end if;
end $$;

-- Laufende Timer mit der Push-Adresse des Geräts, auf dem sie gestellt wurden. Nach dem Senden sind sie weg.
create table rezept_timer (
  id uuid primary key,
  nutzer_id uuid not null,
  ende timestamptz not null,
  text text not null check (length(text) between 1 and 300),
  weg text not null check (length(weg) < 300 and weg ~ '^#/[^[:space:]]*$'),
  -- nur die Push-Dienste der Browser, damit niemand den Server woandershin schicken kann
  endpoint text not null check (length(endpoint) < 1000 and endpoint ~
    '^https://([a-z0-9-]+\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/'),
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{87}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{22}$'));
create index rezept_timer_ende on rezept_timer(ende);

-- Kennwort des Zeitplans und Schlüsselpaar für Push. Das Paar erzeugt die Funktion timer-push beim ersten Aufruf selbst.
create table rezept_push_zugang (
  id int primary key default 1 check (id = 1),
  adresse text not null,
  ruf text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  jwk jsonb);
insert into rezept_push_zugang(adresse) values ('https://zhsjihcxtekymliiccou.supabase.co/functions/v1/timer-push');

do $$ declare t text; begin
  foreach t in array array['rezept_timer', 'rezept_push_zugang'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;

-- Die Restzeit statt der Uhrzeit: Die Uhr des Handys darf falsch gehen.
create function rezept_timer_stellen(p_id uuid, p_sekunden numeric, p_text text, p_weg text, p_endpoint text, p_p256dh text, p_auth text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not darf_rezepte() then raise exception 'nicht erlaubt' using errcode = '42501'; end if;
  if p_sekunden is null or p_sekunden not between 0 and 90000 then raise exception 'Zeit ungültig' using errcode = '22023'; end if;
  if (select count(*) from rezept_timer where nutzer_id = auth.uid()) >= 30 then raise exception 'zu viele Timer' using errcode = '22023'; end if;
  insert into rezept_timer values (p_id, auth.uid(), now() + make_interval(secs => p_sekunden), p_text, p_weg, p_endpoint, p_p256dh, p_auth)
    on conflict (id) do nothing;
end $$;

create function rezept_timer_weg(p_ids uuid[]) returns void language sql security definer set search_path = public as $$
  delete from rezept_timer where id = any(p_ids) and nutzer_id = auth.uid()
$$;

-- Holt fällige Timer genau einmal ab. Die 5 Sekunden Vorlauf gleichen den Takt von 10 Sekunden aus.
create function rezept_timer_faellig() returns setof rezept_timer language sql security definer set search_path = public as $$
  delete from rezept_timer where ende <= now() + interval '5 seconds' returning *
$$;

create function rezept_timer_anstossen() returns void language plpgsql security definer set search_path = public as $$
declare z rezept_push_zugang;
begin
  if not exists (select 1 from rezept_timer where ende <= now() + interval '5 seconds') then return; end if;
  select * into z from rezept_push_zugang;
  perform net.http_post(url := z.adresse, body := '{}'::jsonb, timeout_milliseconds := 20000,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-timer', z.ruf));
end $$;

revoke all on function rezept_timer_stellen(uuid, numeric, text, text, text, text, text), rezept_timer_weg(uuid[]),
  rezept_timer_faellig(), rezept_timer_anstossen() from public, anon, authenticated;
grant execute on function rezept_timer_stellen(uuid, numeric, text, text, text, text, text), rezept_timer_weg(uuid[]) to authenticated;

-- In der lokalen Test-Datenbank fehlen Rolle und Erweiterungen.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    revoke all on rezept_timer, rezept_push_zugang from service_role;
    grant select, update on rezept_push_zugang to service_role;
    grant execute on function rezept_timer_faellig() to service_role;
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') and exists (select 1 from pg_extension where extname = 'pg_net') then
    perform cron.schedule('rezept-timer', '10 seconds', 'select public.rezept_timer_anstossen()');
    -- Der Takt schreibt jedes Mal eine Protokollzeile; nur die eigenen werden aufgeräumt.
    perform cron.schedule('rezept-timer-protokoll', '23 3 * * *',
      $p$delete from cron.job_run_details where end_time < now() - interval '1 day' and jobid in (select jobid from cron.job where jobname = 'rezept-timer')$p$);
  end if;
end $$;
