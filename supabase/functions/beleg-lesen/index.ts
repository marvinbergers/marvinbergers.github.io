// Supabase Edge Function: liest einen Beleg/ein Angebot (Foto oder PDF) mit Claude aus. Speichert nichts.
// Nur für Familienmitglieder mit Kosten-Schreibrecht. Secrets wie spartipps: ANTHROPIC_API_KEY, APP_PUBLISHABLE_KEY, optional APP_ORIGIN.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.0';
import Anthropic from 'npm:@anthropic-ai/sdk@1.15.0';
import { bereinige, inhalt, uebersetze, SYSTEM, SCHEMA, MODELL } from './logic.ts';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://marvinbergers.github.io',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json(405, { fehler: 'nur POST' });

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer /, '');
  if (!token) return json(401, { fehler: 'nicht angemeldet' });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, (Deno.env.get('APP_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY'))!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: u, error: ue } = await sb.auth.getUser(token);
  if (ue || !u?.user) return json(401, { fehler: 'nicht angemeldet' });
  const { data: darf } = await sb.rpc('darf_kosten_bearbeiten');
  if (darf !== true) return json(403, { fehler: 'Belege lesen dürfen nur Bearbeiter' });

  const b = bereinige(await req.json().catch(() => null));
  if (!b.ok) return json(400, { fehler: b.fehler });

  let antwort;
  try {
    antwort = await claude.beta.messages.create({
      model: MODELL,
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: inhalt(b.z) }],
    } as any);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { fehler: 'Claude ist gerade ausgelastet – bitte später nochmal.' });
    if (e instanceof Anthropic.AuthenticationError) return json(500, { fehler: 'Claude-Schlüssel fehlt oder ist ungültig (Secret ANTHROPIC_API_KEY).' });
    if (e instanceof Anthropic.APIError) return json(502, { fehler: `Claude-Fehler ${e.status}` });
    return json(502, { fehler: 'Claude nicht erreichbar' });
  }
  if (antwort.stop_reason === 'refusal') return json(502, { fehler: 'Claude hat die Anfrage abgelehnt.' });
  if (antwort.stop_reason === 'max_tokens') return json(502, { fehler: 'Antwort unvollständig.' });
  // Nach einem Modellwechsel (Fallback) steht die gültige Antwort im letzten Textblock.
  const textBlock = antwort.content.filter((x: any) => x.type === 'text').at(-1) as any;
  let daten;
  try { daten = JSON.parse(textBlock?.text ?? ''); } catch { return json(502, { fehler: 'Antwort unvollständig.' }); }
  return json(200, { felder: uebersetze(daten, b.z.ids, b.z.art), modell: antwort.model });
});
