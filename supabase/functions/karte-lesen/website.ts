// Sucht zur gelesenen Karte passende Rezeptseiten bei HelloFresh: bessere Fotos und Gegenprobe der Mengen.
// Welches Foto wirklich dasselbe Bild zeigt, entscheidet die App (js/lib/bildvergleich.js), denn Seiten mit gleichen Zutaten zeigen teils ein anderes Gericht.
// Gefunden wird über das öffentliche Rezeptverzeichnis (Sitemap). Die Karte bleibt maßgeblich,
// denn auf der Website stehen oft andere Fassungen desselben Gerichts.
import type { Zutat } from './logic.ts';

const VERZEICHNIS = 'https://www.hellofresh.de/sitemap_recipe_pages.xml';
const KANDIDATEN = 5;
const HALTBAR = 6 * 3600_000;

export const schluessel = (t: string) => t.toLowerCase().replace(/ß|sz/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const dreier = (t: string) => { const s = new Set<string>(); const x = ` ${t} `; for (let i = 0; i < x.length - 2; i++) s.add(x.slice(i, i + 3)); return s; };
/** 0 bis 1, unempfindlich gegen andere Wortbildung (Paprikacremesoße, cremige Paprikasoße). */
export function aehnlich(a: Set<string>, b: Set<string>) { let n = 0; for (const x of a) if (b.has(x)) n++; return (2 * n) / (a.size + b.size || 1); }

export function kandidaten(titel: string, adressen: string[]) {
  const t = dreier(schluessel(titel));
  return adressen.map((url) => {
    const slug = url.split('/').pop()!.replace(/-[0-9a-f]{24}$/, '');
    return { url, punkte: aehnlich(t, dreier(schluessel(slug.replace(/-?thermomix/, '')))) - (slug.includes('thermomix') ? 0.15 : 0) };
  }).filter((k) => k.punkte > 0.45).sort((a, b) => b.punkte - a.punkte).slice(0, KANDIDATEN).map((k) => k.url);
}

export type Seite = { url: string; bild: string; kcal: number | null; zutaten: { name: string; mengen: Record<string, number> }[] };

/** Rezeptdaten aus dem HTML der Seite oder null. */
export function leseSeite(html: string): Seite | null {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const r = JSON.parse(m[1]).props.pageProps.ssrPayload.recipe;
    const namen = new Map(r.ingredients.map((i: any) => [i.id, i.name]));
    const zutaten = new Map<string, { name: string; mengen: Record<string, number> }>();
    for (const y of r.yields) for (const i of y.ingredients) {
      const name = `${namen.get(i.id) ?? ''}`;
      if (!zutaten.has(i.id)) zutaten.set(i.id, { name, mengen: {} });
      if (i.amount > 0) zutaten.get(i.id)!.mengen[y.yields] = i.amount;
    }
    if (!/^\/[\w./-]+\.(jpe?g|png)$/i.test(r.imagePath ?? '') || !/^https:\/\/www\.hellofresh\.de\/recipes\//.test(r.websiteUrl ?? '')) return null;
    const kcal = (r.nutrition ?? []).find((n: any) => /kcal/i.test(n.unit ?? ''))?.amount ?? null;
    return { url: r.websiteUrl, kcal, bild: `https://img.hellofresh.com/f_jpg,fl_lossy,q_auto,w_1600/hellofresh_s3${r.imagePath}`, zutaten: [...zutaten.values()] };
  } catch { return null; }
}

/** Vergleicht Karte und Seite. passt: dieselbe Fassung des Rezepts. */
export function vergleiche(zutaten: Zutat[], kcal: number | null, seite: Seite) {
  const karte = zutaten.filter((z) => !z.vorrat);
  const web = seite.zutaten.map((z) => ({ ...z, d: dreier(schluessel(z.name)) }));
  let gefunden = 0; let gleich = 0;
  const abweichungen: string[] = [];
  for (const z of karte) {
    const d = dreier(schluessel(z.name));
    const [w] = web.map((x) => ({ x, p: aehnlich(d, x.d) })).sort((a, b) => b.p - a.p);
    if (!w || w.p < 0.6) continue;
    gefunden++;
    if (z.mengen['2'] === w.x.mengen['2']) gleich++;
    for (const p of ['2', '3', '4']) {
      const [k, s] = [z.mengen[p], w.x.mengen[p]];
      if (k != null && s != null && k !== s) abweichungen.push(`${z.name} für ${p}: Karte ${de(k)}, HelloFresh-Website ${de(s)}${z.einheit ? ` ${z.einheit}` : ''}.`);
    }
  }
  const n = karte.length || 1;
  const nah = kcal != null && seite.kcal != null && Math.abs(kcal - seite.kcal) <= 5;
  const punkte = gefunden / n + gleich / n + (nah ? 0.5 : 0);
  return { punkte, abweichungen, passt: karte.length > 2 && gefunden / n >= 0.85 && gleich / n >= (nah ? 0.6 : 0.8) };
}
const de = (n: number) => `${n}`.replace('.', ',');

let verzeichnis: { stand: number; adressen: string[] } | null = null;
async function hole(url: string, abbruch: AbortSignal) {
  const r = await fetch(url, { signal: abbruch, headers: { Accept: 'text/html,application/xml', 'Accept-Language': 'de' } });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.text();
}
async function adressen(abbruch: AbortSignal) {
  if (verzeichnis && Date.now() - verzeichnis.stand < HALTBAR) return verzeichnis.adressen;
  const alle = [...(await hole(VERZEICHNIS, abbruch)).matchAll(/<loc>(https:\/\/www\.hellofresh\.de\/recipes\/[a-z0-9-]+)<\/loc>/g)].map((m) => m[1]);
  verzeichnis = { stand: Date.now(), adressen: alle };
  return alle;
}

/**
 * → { link, abweichungen, bilder } oder null. link nur bei derselben Fassung (Thermomix-Seiten haben andere Schritte).
 * Fehler sind hier nie schlimm: dann bleibt es beim Kartenfoto.
 */
export async function findeSeite(titel: string, zutaten: Zutat[], kcal: number | null) {
  if (!titel) return null;
  const abbruch = AbortSignal.timeout(20_000);
  try {
    const urls = kandidaten(titel, await adressen(abbruch));
    const geholt = await Promise.allSettled(urls.map(async (u) => leseSeite(await hole(u, abbruch))));
    const seiten = geholt.flatMap((s) => (s.status === 'fulfilled' && s.value ? [{ s: s.value, v: vergleiche(zutaten, kcal, s.value) }] : []))
      .sort((a, b) => b.v.punkte - a.v.punkte);
    const treffer = seiten.find((t) => t.v.passt && !t.s.url.includes('thermomix'));
    return { link: treffer?.s.url ?? null, abweichungen: treffer?.v.abweichungen ?? [], bilder: [...new Set(seiten.map((t) => t.s.bild))] };
  } catch { return null; }
}
