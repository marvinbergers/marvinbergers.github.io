// Supabase Edge Function: liest eine HelloFresh-Karte (Vorder- und Rückseite) mit Claude aus und sucht die Rezeptseite dazu.
// Speichert nichts. Nur für die Freigabeliste der Rezepte-App. Secrets wie beleg-lesen.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.0';
import Anthropic from 'npm:@anthropic-ai/sdk@1.15.0';
import { bereinige, inhalt, uebersetze, SYSTEM, SCHEMA, MODELL } from './logic.ts';
import { findeSeite } from './website.ts';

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
  const { data: darf } = await sb.rpc('darf_rezepte');
  if (darf !== true) return json(403, { fehler: 'nicht freigeschaltet' });

  const b = bereinige(await req.json().catch(() => null));
  if (!b.ok) return json(400, { fehler: b.fehler });

  let antwort;
  try {
    antwort = await claude.beta.messages.create({
      model: MODELL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: inhalt(b.bilder) }],
    } as any);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { fehler: 'Claude ist gerade ausgelastet – bitte später nochmal.' });
    if (e instanceof Anthropic.AuthenticationError) return json(500, { fehler: 'Claude-Schlüssel fehlt oder ist ungültig (Secret ANTHROPIC_API_KEY).' });
    if (e instanceof Anthropic.APIError) return json(502, { fehler: `Claude-Fehler ${e.status}` });
    return json(502, { fehler: 'Claude nicht erreichbar' });
  }
  // 422: Noch einmal versuchen hilft kaum, die App speichert dann nur die Fotos.
  if (antwort.stop_reason === 'refusal') return json(422, { fehler: 'Claude hat die Anfrage abgelehnt.' });
  if (antwort.stop_reason !== 'end_turn') return json(502, { fehler: 'Antwort unvollständig.' });
  // Nach einem Modellwechsel (Fallback) steht die gültige Antwort im letzten Textblock.
  const textBlock = antwort.content.filter((x: any) => x.type === 'text').at(-1) as any;
  let karte;
  try { karte = uebersetze(JSON.parse(textBlock?.text ?? '')); } catch { return json(502, { fehler: 'Antwort unvollständig.' }); }
  const website = await findeSeite(karte.felder.titel, karte.felder.zutaten, karte.kcal);
  return json(200, { ...karte, website, modell: antwort.model });
});
