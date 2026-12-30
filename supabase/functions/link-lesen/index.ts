// Edge Function link-lesen: Rezept von einer Webseite oder aus eingefügtem Text. Nur für freigeschaltete Köche.
// Bereitstellen mit abgeschalteter JWT-Prüfung; die Anmeldung prüft die Funktion selbst.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.119.0';
import Anthropic from 'npm:@anthropic-ai/sdk@1.15.0';
import { Abgelehnt, MAX_BILD, MAX_SEITE, adresse, alsText, hole } from './holen.ts';
import { MAX_TEXT, MODELL, SCHEMA, SYSTEM, ausClaude, ausHelloFresh, ausSchema, fertig, klartext, seitenbild } from './logic.ts';

const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('APP_ORIGIN') ?? 'https://marvinbergers.github.io',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const claude = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });
const GESPERRT = 'Die Seite lässt sich nicht abrufen. Kopiere den Rezepttext und füge ihn unten ein.';
const KEIN = 'Hier war kein Rezept zu finden. Kopiere den Rezepttext und füge ihn unten ein.';

/** Erstes brauchbares Foto als Base64; ohne Foto geht es auch. */
async function foto(urls: string[], basis?: string) {
  const abbruch = AbortSignal.timeout(12_000);
  for (const t of urls) {
    const u = adresse(t, basis);
    if (!u) continue;
    try {
      const { bytes, typ } = await hole(u, MAX_BILD, 'image/jpeg,image/png,image/webp', abbruch);
      const art = typ.match(/^image\/(jpeg|png|webp)/)?.[0];
      if (!art || bytes.length < 5000) continue;
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return { typ: art, daten: btoa(s) };
    } catch { /* nächstes */ }
  }
  return null;
}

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

  const body = await req.json().catch(() => null);
  let text = typeof body?.text === 'string' ? body.text.trim().slice(0, MAX_TEXT) : '';
  let bilder: string[] = [];
  let basis: string | undefined;
  if (!text) {
    const url = adresse(body?.url);
    if (!url) return json(422, { fehler: 'Diese Adresse geht nicht. Sie muss mit https beginnen.' });
    let html: string;
    try {
      const seite = await hole(url, MAX_SEITE, 'text/html,application/xhtml+xml', AbortSignal.timeout(20_000));
      if (seite.typ && !/html|xml/.test(seite.typ)) return json(422, { fehler: KEIN });
      html = alsText(seite.bytes, seite.typ); basis = seite.url.href;
    } catch (e) {
      if (!(e instanceof Abgelehnt)) console.warn('Abruf', (e as Error)?.name);
      return json(422, { fehler: GESPERRT });
    }
    const hf = /(^|\.)hellofresh\.[a-z]+$/.test(new URL(basis).hostname) ? ausHelloFresh(html) : null;
    const schema = hf ? null : ausSchema(html);
    const direkt = hf ?? (schema?.titel && schema.zutaten.length && schema.schritte.length ? fertig(schema) : null);
    if (direkt) return json(200, { felder: direkt.felder, hinweise: direkt.hinweise, bild: await foto(direkt.bilder, basis) });
    bilder = schema?.bilder ?? seitenbild(html);
    text = klartext(html);
    // Seiten, die ihren Inhalt erst im Browser aufbauen, oder Anmeldeseiten: nichts zu lesen.
    if (text.length < 200) return json(422, { fehler: KEIN });
  }

  let antwort;
  try {
    antwort = await claude.beta.messages.create({
      model: MODELL,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: `<text>\n${text}\n</text>\nÜbertrage das Rezept in das vorgegebene Format.` }],
    } as any);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { fehler: 'Claude ist gerade ausgelastet. Bitte später noch einmal.' });
    if (e instanceof Anthropic.APIError) return json(502, { fehler: `Claude-Fehler ${e.status}` });
    return json(502, { fehler: 'Claude nicht erreichbar' });
  }
  if (antwort.stop_reason === 'refusal') return json(422, { fehler: KEIN });
  if (antwort.stop_reason !== 'end_turn') return json(502, { fehler: 'Antwort unvollständig.' });
  const textBlock = antwort.content.filter((x: any) => x.type === 'text').at(-1) as any;
  let roh;
  try { roh = ausClaude(JSON.parse(textBlock?.text ?? ''), bilder); } catch { return json(502, { fehler: 'Antwort unvollständig.' }); }
  if (!roh) return json(422, { fehler: KEIN });
  const r = fertig(roh);
  return json(200, { felder: r.felder, hinweise: r.hinweise, bild: await foto(r.bilder, basis) });
});
