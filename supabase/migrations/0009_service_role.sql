-- Rechte für den Secret key (Rolle service_role), den die PC-Werkzeuge nutzen (tools/export, tools/kosten).
-- Neuere Supabase-Projekte geben neuen Tabellen in public keine Rechte mehr automatisch; ohne diese Datei
-- melden Export und Kosten-Schnittstelle „permission denied for table …“.
-- Betrifft nur service_role: anon und authenticated bleiben wie in 0002/0008 geregelt (RLS gilt dort weiter).
-- Kann gefahrlos mehrfach ausgeführt werden. Am 02.12.2026 im Projekt bereits per SQL Editor ausgeführt.

-- In Umgebungen ohne die Rolle (lokale Test-Datenbank) passiert nichts.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant usage on schema public to service_role;
    grant all on all tables in schema public to service_role;
    grant all on all sequences in schema public to service_role;
    grant execute on all functions in schema public to service_role;

    -- auch für Tabellen, Sequenzen und Funktionen aus späteren Migrationen
    alter default privileges in schema public grant all on tables to service_role;
    alter default privileges in schema public grant all on sequences to service_role;
    alter default privileges in schema public grant execute on functions to service_role;
  end if;
end
$$;
