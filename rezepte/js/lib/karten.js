// Sammelimport der Rezeptkarten: Fotos zu Karten ordnen, lesen lassen, unter „Zu prüfen“ ablegen.
import { KarteUnlesbar } from '../data/remote.js';
import { GLEICH, KARTE, WEB, uebereinstimmung } from './bildvergleich.js';
import * as bilder from './bild.js';

/** Vergleichsform für Namen; Umlaute können in Dateinamen zerlegt oder durch „_“ ersetzt sein. */
export const namensform = (t) => `${t ?? ''}`.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

const vergleiche = (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true });

/** Gleiche Dateien nur einmal. pruefsumme(datei) wird nur bei gleicher Größe gebraucht. */
export async function ohneDoppelte(dateien, pruefsumme) {
  const nachGroesse = new Map();
  for (const d of dateien) nachGroesse.set(d.size, [...(nachGroesse.get(d.size) ?? []), d]);
  const doppelt = new Set();
  for (const gruppe of nachGroesse.values()) {
    if (gruppe.length < 2) continue;
    const da = new Set();
    for (const d of gruppe) { const p = await pruefsumme(d); if (da.has(p)) doppelt.add(d); da.add(p); }
  }
  return dateien.filter((d) => !doppelt.has(d));
}

/**
 * → [{ name, fotos: [datei, datei?], sicher }]. „Titel-1“ und „Titel-2“ gehören zusammen;
 * alle übrigen Fotos werden in der gewählten Reihenfolge zu zweit gelegt (sicher: false).
 */
export function paare(dateien) {
  const gruppen = new Map(); const rest = [];
  for (const d of dateien) {
    const m = d.name.normalize('NFC').match(/^(.*\D)\s*[-_ ]([12])(?:\s*\(\d+\)|\s\d+)?\.[a-z]+$/i);
    if (!m) { rest.push(d); continue; }
    const k = namensform(m[1]);
    const g = gruppen.get(k) ?? { name: m[1].replace(/[-_\s]+$/, '').replace(/_/g, ''), seiten: {} };
    if (g.seiten[m[2]]) rest.push(d); else g.seiten[m[2]] = d;
    gruppen.set(k, g);
  }
  const fertig = [];
  for (const g of gruppen.values()) {
    if (g.seiten[1] && g.seiten[2]) fertig.push({ name: g.name, fotos: [g.seiten[1], g.seiten[2]], sicher: true });
    else rest.push(g.seiten[1] ?? g.seiten[2]);
  }
  rest.sort((a, b) => dateien.indexOf(a) - dateien.indexOf(b));
  const offen = [];
  for (let i = 0; i < rest.length; i += 2) offen.push({ name: '', fotos: rest.slice(i, i + 2), sicher: false });
  return [...fertig.sort(vergleiche), ...offen];
}

export const pruefsumme = async (d) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await d.arrayBuffer()))].join();

const GLEICHZEITIG = 2;
/** Läuft weiter, während man in der App blättert. teile: ersetzbar für Tests. */
export function neuerImport(store, teile = bilder) {
  let karten = []; let laeuft = false; let wach = null; let nr = 0;
  const hoerer = new Set();
  const melde = () => hoerer.forEach((f) => f());
  const setze = (k, teil) => { Object.assign(k, teil); melde(); };
  const bekannt = () => new Set([...store.aktive(), ...store.zuPruefen()].map((r) => namensform(r.titel)));

  /** Website-Foto, wenn es dasselbe Bild zeigt, sonst Ausschnitt der Karte. */
  async function gerichtfoto(vorn, box, urls) {
    if (!vorn || !box) return null;
    try {
      const k = { ...(await teile.pixel(vorn, ...KARTE, box)) };
      let beste = { wert: GLEICH };
      for (const url of urls) {
        const wert = await store.webFoto(url, 240).then((b) => teile.pixel(b, ...WEB)).then((w) => uebereinstimmung(k, w)).catch(() => 0);
        if (wert > beste.wert) beste = { wert, url };
      }
      if (beste.url) return await teile.verkleinere(await store.webFoto(beste.url, 1600));
    } catch { /* dann das Kartenfoto */ }
    return teile.verkleinere(vorn, box).catch(() => null);
  }

  async function lies(k) {
    setze(k, { stand: 'liest', fehler: null });
    let fotos;
    try { fotos = await Promise.all(k.fotos.map(teile.karte)); } catch { setze(k, { stand: 'fehler', fehler: 'Eins der Fotos lässt sich nicht öffnen.' }); return; }
    try {
      const e = k.vonHand ? null : await store.karteLesen(fotos).catch((x) => { if (x instanceof KarteUnlesbar) return null; throw x; });
      const vertauscht = e?.vorderseite === 2 || (e?.vorderseite === 0 && fotos.length === 1);
      const [vorn, hinten] = vertauscht ? [fotos[1], fotos[0]] : fotos;
      const foto = e ? await gerichtfoto(vorn, e.foto, e.website?.bilder ?? []) : null;
      const felder = e ? { ...e.felder, titel: e.felder.titel || k.name || 'Karte ohne Namen', quell_link: e.website?.link ?? null,
        hinweise: [...e.hinweise, ...(e.website?.abweichungen ?? [])] }
        : { titel: k.name || 'Karte ohne Namen', hinweise: ['Die Karte wurde nicht gelesen. Bitte von Hand ausfüllen.'] };
      const r = await store.speichern(null, { ...felder, quelle: 'hellofresh', status: 'pruefen' }, null, foto, { karte_vorn: vorn, karte_hinten: hinten });
      setze(k, { stand: 'fertig', name: r.titel, fotos: [] });
    } catch { setze(k, { stand: 'fehler', fehler: 'Hat nicht geklappt.' }); }
  }

  async function starte() {
    if (laeuft) return;
    laeuft = true; melde();
    wach = await globalThis.navigator?.wakeLock?.request('screen').catch(() => null);
    const arbeite = async () => { for (let k; (k = karten.find((x) => x.stand === 'bereit'));) await lies(k); };
    await Promise.all(Array.from({ length: GLEICHZEITIG }, arbeite));
    laeuft = false; wach?.release().catch(() => {}); melde();
  }
  return {
    get karten() { return karten; }, get laeuft() { return laeuft; },
    abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    async waehle(dateien) {
      const da = bekannt();
      const neu = paare(await ohneDoppelte([...dateien], pruefsumme)).map((p) => ({ ...p, id: ++nr, stand: p.name && da.has(namensform(p.name)) ? 'vorhanden' : 'bereit' }));
      karten = [...karten.filter((k) => k.stand !== 'fertig' && k.stand !== 'vorhanden'), ...neu]; melde();
    },
    starte,
    entferne(k) { karten = karten.filter((x) => x !== k); melde(); },
    nochmal(k, vonHand = false) { setze(k, { stand: 'bereit', vonHand }); return starte(); },
    leere() { karten = []; melde(); },
  };
}
