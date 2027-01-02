// Supabase Edge Function: meldet abgelaufene Küchentimer per Push.
// Aufruf durch den Zeitplan (Kopfzeile x-timer) zum Senden oder durch die angemeldete App, die den öffentlichen Schlüssel holt.
// Braucht keine eigenen Secrets: Kennwort und Schlüsselpaar liegen in rezept_push_zugang.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.0';
import { neuesPaar, oeffentlich, sende, type Timer } from './logic.ts';

const ORIGIN = Deno.env.get('APP_ORIGIN') ?? 'https://marvinbergers.github.io';
const cors = { 'Access-Control-Allow-Origin': ORIGIN, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Neuer Secret key (SUPABASE_SECRET_KEYS = { name: schlüssel }), sonst der alte service_role-Schlüssel.
function serverSchluessel(): string {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); const w = k.default ?? Object.values(k)[0]; if (typeof w === 'string' && w) return w; } catch { /* Rückfall */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}
const server = createClient(Deno.env.get('SUPABASE_URL')!, serverSchluessel(), { auth: { persistSession: false } });
const ok = ({ data, error }: any) => { if (error) throw error; return data; };
const sha = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).join();

async function zugang() {
  const lies = async () => ok(await server.from('rezept_push_zugang').select('ruf, jwk').single());
  let z = await lies();
  if (!z.jwk) { // erster Aufruf; gewinnt ein anderer gleichzeitig, gilt dessen Paar
    ok(await server.from('rezept_push_zugang').update({ jwk: await neuesPaar() }).eq('id', 1).is('jwk', null));
    z = await lies();
  }
  return z;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { fehler: 'nur POST' });
  try {
    const ruf = req.headers.get('x-timer');
    if (ruf) {
      const z = await zugang();
      if (await sha(ruf) !== await sha(z.ruf)) return json(401, { fehler: 'nicht erlaubt' });
      const faellig = ok(await server.rpc('rezept_timer_faellig')) as Timer[];
      const status = await Promise.all(faellig.map((t) => sende(t, z.jwk, `${ORIGIN}/rezepte/`).catch(() => -1)));
      const schlecht = status.filter((s) => s < 200 || s > 299);
      if (schlecht.length) console.error('Push abgelehnt', schlecht.join());
      return json(200, { status });
    }
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
    if (!token) return json(401, { fehler: 'nicht angemeldet' });
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('APP_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY'))!, { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: u, error } = await sb.auth.getUser(token);
    if (error || !u?.user) return json(401, { fehler: 'nicht angemeldet' });
    if ((await sb.rpc('darf_rezepte')).data !== true) return json(403, { fehler: 'nicht freigeschaltet' });
    return json(200, { schluessel: oeffentlich((await zugang()).jwk) });
  } catch (e) {
    console.error('timer-push', (e as Error)?.message);
    return json(500, { fehler: 'gerade nicht möglich' });
  }
});
