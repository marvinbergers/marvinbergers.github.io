// Supabase Edge Function: gleicht Belege und Angebote zwischen App und OneDrive ab (Ablauf in ablauf.ts).
// Aufruf durch den Zeitplan (Kopfzeile x-abgleich) oder durch die App nach dem Speichern (angemeldeter Kosten-Bearbeiter).
// Secrets: ONEDRIVE_SCHLUESSEL, ONEDRIVE_RUF, ONEDRIVE_ORDNER_RECHNUNGEN, ONEDRIVE_ORDNER_ANGEBOTE, ONEDRIVE_ORDNER_EINGANG,
// ONEDRIVE_BAUVORHABEN, dazu die vorhandenen R2_*, ANTHROPIC_API_KEY, APP_PUBLISHABLE_KEY.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.0';
import { AwsClient } from 'https://esm.sh/aws4fetch@1.0.20';
import Anthropic from 'npm:@anthropic-ai/sdk@1.15.0';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { MODELL } from '../beleg-lesen/logic.ts';
import { anleitung, entschluessele, schema, system, uebersetzeOd, verschluessele } from './logic.ts';
import { gleicheAb, Voruebergehend } from './ablauf.ts';
import { erneuere, onedrive } from './graph.ts';

const env = (k: string) => { const v = Deno.env.get(k); if (!v) throw new Error(`Secret fehlt: ${k}`); return v; };
const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://marvinbergers.github.io',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const sha = async (b: Uint8Array) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join('');

// Neuer Secret key (SUPABASE_SECRET_KEYS = { name: schlüssel }), sonst der alte service_role-Schlüssel.
function serverSchluessel(): string {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'); const w = k.default ?? Object.values(k)[0]; if (typeof w === 'string' && w) return w; } catch { /* Rückfall */ }
  return env('SUPABASE_SERVICE_ROLE_KEY');
}

async function darf(req: Request) {
  const ruf = req.headers.get('x-abgleich');
  if (ruf) return await sha(new TextEncoder().encode(ruf)) === await sha(new TextEncoder().encode(env('ONEDRIVE_RUF')));
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return false;
  const sb = createClient(env('SUPABASE_URL'), Deno.env.get('APP_PUBLISHABLE_KEY') ?? env('SUPABASE_ANON_KEY'), { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: u } = await sb.auth.getUser(token);
  return !!u?.user && (await sb.rpc('darf_kosten_bearbeiten')).data === true;
}

async function lies({ bytes, typ, gewerke }: any) {
  const ids: Record<string, string> = {};
  const liste = gewerke.map((g: any, i: number) => { ids[`G${i + 1}`] = g.id; return { kurz: `G${i + 1}`, name: g.name, bereich: g.bereich }; });
  const quelle = { type: 'base64', media_type: typ, data: encodeBase64(bytes) };
  let a: any;
  try {
    a = await new Anthropic({ apiKey: env('ANTHROPIC_API_KEY') }).beta.messages.create({
      model: MODELL, max_tokens: 4000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: schema() } }, system: system(env('ONEDRIVE_BAUVORHABEN')),
      messages: [{ role: 'user', content: [{ type: typ === 'application/pdf' ? 'document' : 'image', source: quelle }, { type: 'text', text: anleitung(liste) }] }],
    } as any);
  } catch (e) {
    // Nur ein Problem mit genau dieser Datei zählt als Fehlversuch.
    if (e instanceof Anthropic.BadRequestError) throw new Error('Claude konnte die Datei nicht öffnen');
    throw new Voruebergehend(e instanceof Anthropic.AuthenticationError ? 'Claude-Schlüssel ist ungültig' : 'Claude ist gerade nicht erreichbar');
  }
  if (a.stop_reason === 'refusal' || a.stop_reason === 'max_tokens') throw new Error('Claude hat das Dokument nicht gelesen');
  return uebersetzeOd(JSON.parse(a.content.filter((x: any) => x.type === 'text').at(-1)?.text ?? ''), ids);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { fehler: 'nur POST' });
  if (!await darf(req)) return json(403, { fehler: 'nicht erlaubt' });

  const sb = createClient(env('SUPABASE_URL'), serverSchluessel(), { auth: { persistSession: false } });
  const gut = ({ data, error }: any) => { if (error) throw new Voruebergehend(`Datenbank: ${error.message}`); return data; };
  const alle = async (t: string) => { const z: any[] = []; for (let v = 0; ; v += 1000) { const s = gut(await sb.from(t).select('*').order('id').range(v, v + 999)); z.push(...s); if (s.length < 1000) return z; } };
  const zugangSetzen = async (p: any) => gut(await sb.from('onedrive_zugang').update(p).eq('id', 1));

  const [zugang] = gut(await sb.rpc('onedrive_sperre'));
  if (!zugang) return json(200, { stand: 'läuft schon oder nicht verbunden' });
  try {
    const schluessel = env('ONEDRIVE_SCHLUESSEL');
    const t = await erneuere(zugang.client_id, await entschluessele(zugang.refresh_token, schluessel));
    await zugangSetzen({ refresh_token: await verschluessele(t.refresh, schluessel) });

    const r2 = new AwsClient({ accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'), service: 's3', region: 'auto' });
    const basis = `${(Deno.env.get('R2_ENDPOINT') ?? `https://${Deno.env.get('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`).replace(/\/+$/, '')}/${env('R2_BUCKET')}`;
    const url = (k: string) => `${basis}/${k.split('/').map(encodeURIComponent).join('/')}`;
    const heute = new Date().toISOString().slice(0, 10);
    const ergebnis = await gleicheAb({
      jetzt: () => new Date(), sha, start: zugang.start_am,
      heuteGelesen: gut(await sb.from('onedrive_dateien').select('id').gte('gelesen_am', heute)).length,
      db: {
        dateien: () => alle('onedrive_dateien'), eintraege: alle,
        merke: async ({ id, ...z }: any) => gut(id ? await sb.from('onedrive_dateien').update(z).eq('id', id).select().single() : await sb.from('onedrive_dateien').insert(z).select().single()),
        gewerke: async () => gut(await sb.from('kosten_gewerke').select('id,name,bereich').is('geloescht_am', null).order('sortierung')),
        insert: async (tab: string, z: any) => gut(await sb.from(tab).insert(z).select().single()),
        erststandFertig: () => zugangSetzen({ start_am: new Date().toISOString() }),
      },
      od: onedrive(t.zugriff, { rechnungen: env('ONEDRIVE_ORDNER_RECHNUNGEN'), angebote: env('ONEDRIVE_ORDNER_ANGEBOTE'), eingang: env('ONEDRIVE_ORDNER_EINGANG') }),
      r2: {
        laden: async (k: string) => { const r = await r2.fetch(url(k)); if (!r.ok) throw new Error(`Dokument der App nicht ladbar (${r.status})`); return new Uint8Array(await r.arrayBuffer()); },
        put: async (k: string, b: Uint8Array, typ: string) => { const r = await r2.fetch(url(k), { method: 'PUT', body: b as BodyInit, headers: { 'Content-Type': typ } }); if (!r.ok) throw new Voruebergehend(`Speicher antwortet mit Fehler ${r.status}`); },
      },
      lies,
    });
    await zugangSetzen({ lauf_seit: null, letzter_lauf: new Date().toISOString(), fehler: null });
    return json(200, ergebnis);
  } catch (e) {
    const text = `${(e as any)?.message ?? e}`.slice(0, 300);
    console.error(text);
    await zugangSetzen({ lauf_seit: null, fehler: text }).catch(() => {});
    return json(502, { fehler: text });
  }
});
