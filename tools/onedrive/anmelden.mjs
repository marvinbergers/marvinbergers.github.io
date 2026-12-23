// Verbindet die App einmalig mit OneDrive (oder neu, wenn die Anmeldung abgelaufen ist).
// Aufruf: node tools/onedrive/anmelden.mjs <Anwendungs-ID>     Danach reicht der Aufruf ohne ID.
// Zeigt nur den Gerätecode an, nie Schlüssel. Der Anmeldeschlüssel wird verschlüsselt in der Datenbank abgelegt.
import { ladeEnv } from '../kosten/verbindung.mjs';
import { createClient } from '@supabase/supabase-js';
import { verschluessele } from '../../supabase/functions/onedrive-abgleich/logic.ts';
import { LOGIN, SCOPE } from '../../supabase/functions/onedrive-abgleich/graph.ts';

const form = async (pfad, daten) => { const r = await fetch(LOGIN + pfad, { method: 'POST', body: new URLSearchParams(daten) }); return { ok: r.ok, j: await r.json() }; };
async function main() {
  ladeEnv();
  for (const k of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'ONEDRIVE_SCHLUESSEL', 'ONEDRIVE_RUF']) if (!process.env[k]) throw new Error(`Fehlt in tools/export/.env: ${k} (erst schluessel.mjs ausführen)`);
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const alt = await sb.from('onedrive_zugang').select('client_id').maybeSingle();
  if (alt.error) throw new Error(`Datenbank: ${alt.error.message}`);
  const client_id = process.argv[2] ?? alt.data?.client_id ?? '';
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(client_id)) throw new Error('Bitte die Anwendungs-ID angeben: node tools/onedrive/anmelden.mjs 12345678-abcd-…');
  const g = await form('devicecode', { client_id, scope: SCOPE });
  if (!g.ok) throw new Error(`Microsoft lehnt ab: ${g.j.error_description ?? g.j.error}`);
  console.log(`\n1. Öffnen:        ${g.j.verification_uri}\n2. Code eingeben: ${g.j.user_code}\n3. Mit dem Microsoft-Konto anmelden, in dem deine Dokumente liegen, und erlauben.\n\nWarte auf die Anmeldung …`);
  let pause = g.j.interval ?? 5;
  for (const ende = Date.now() + g.j.expires_in * 1000; Date.now() < ende;) {
    await new Promise((f) => setTimeout(f, pause * 1000));
    const t = await form('token', { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_id, device_code: g.j.device_code });
    if (t.ok) {
      const zeile = { id: 1, client_id, refresh_token: await verschluessele(t.j.refresh_token, process.env.ONEDRIVE_SCHLUESSEL), fehler: null, lauf_seit: null };
      const r = await sb.from('onedrive_zugang').upsert(zeile); if (r.error) throw new Error(`Datenbank: ${r.error.message}`);
      const e = await sb.rpc('onedrive_einrichten', { p_url: `${process.env.SUPABASE_URL}/functions/v1/onedrive-abgleich`, p_ruf: process.env.ONEDRIVE_RUF });
      if (e.error) throw new Error(`Zeitplan: ${e.error.message}`);
      console.log('Verbunden. Der Abgleich läuft ab jetzt alle 15 Minuten.'); return;
    }
    if (t.j.error === 'slow_down') pause += 5; else if (t.j.error !== 'authorization_pending') throw new Error(`Anmeldung abgebrochen: ${t.j.error_description ?? t.j.error}`);
  }
  throw new Error('Der Code ist abgelaufen. Bitte nochmal starten.');
}
main().catch((e) => { console.error(`\nFehler: ${e.message}`); process.exitCode = 1; });
