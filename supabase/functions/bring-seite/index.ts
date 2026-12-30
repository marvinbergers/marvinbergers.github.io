// Edge Function bring-seite: öffentliche Zutatenliste für den Bring-Import, nur mit gültigem Schlüssel (24 Stunden).
// Bereitstellen mit abgeschalteter JWT-Prüfung, denn Bring meldet sich nicht an.
import { istSchluessel, seite } from './seite.ts';

const kopf = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const nicht = (status: number, text: string) => new Response(text, { status, headers: { ...kopf, 'Content-Type': 'text/plain; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return nicht(405, 'nur GET');
  const s = new URL(req.url).searchParams.get('s');
  if (!istSchluessel(s)) return nicht(404, 'nicht gefunden');
  const schluessel = Deno.env.get('APP_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!;
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/bring_freigabe`, {
    method: 'POST', headers: { apikey: schluessel, 'Content-Type': 'application/json' }, body: JSON.stringify({ s }),
  }).catch(() => null);
  if (!r?.ok) return nicht(502, 'gerade nicht erreichbar');
  const freigabe = await r.json();
  return freigabe ? new Response(seite(freigabe), { headers: kopf }) : nicht(404, 'nicht gefunden');
});
