// Kern der Kosten-Werkzeuge: Werte normalisieren und Einträge ohne Doppelungen speichern (über extern_id).
import { createHash, randomUUID } from 'node:crypto';
import { safeName } from '../../bautagebuch/js/lib/keys.js';

export const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', webp: 'image/webp' };
const STATUS = ['Angebot', 'Vergleichsangebot', 'beauftragt', 'Nachtrag offen', 'Nachtrag beauftragt', 'abgelehnt'];
const ARTEN = ['Rechnung', 'Abschlag', 'Schlussrechnung', 'Bon', 'Gutschrift'];

/** Excel-/JSON-Zellwert → einfacher Wert (Formelergebnis, Rich Text, Hyperlink). */
export function wert(v) {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'object') {
    if ('result' in v) return wert(v.result);
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if ('text' in v) return wert(v.text);
    if ('error' in v) return null;
  }
  return v;
}

export function zahl(v) {
  v = wert(v);
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v;
  const t = `${v}`.trim().replace(/\s|€/g, '');
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t);
  return Number.isFinite(n) ? n : null;
}

/** Datum → 'JJJJ-MM-TT' (Date, ISO, „11.08.2026“). */
export function datum(v) {
  v = wert(v);
  if (v == null || v === '') return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = `${v}`.trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? `20${m[3]}` : m[3]; return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
  return null;
}

export const jaNein = (v) => { v = wert(v); return v === true || /^(ja|x|true|1)$/i.test(`${v ?? ''}`.trim()); };
const text = (v) => `${wert(v) ?? ''}`.trim();

/** Partei aus Code oder Anzeigenamen. namen = { wir: '<Name>', eltern: '<Name>' } (aus den Einstellungen). */
export function partei(v, namen = {}) {
  const t = text(v).toLowerCase();
  if (!t || t === 'gemeinsam') return 'gemeinsam';
  if (t === 'wir' || t === `${namen.wir ?? ''}`.toLowerCase()) return 'wir';
  if (t === 'eltern' || t === `${namen.eltern ?? ''}`.toLowerCase()) return 'eltern';
  return 'gemeinsam';
}
export function bezahltVon(v, namen = {}) {
  const t = text(v).toLowerCase();
  return t === 'eltern' || (namen.eltern && t === namen.eltern.toLowerCase()) ? 'eltern' : 'wir';
}

const gewerkFinden = (gewerke, name) => {
  const t = text(name).toLowerCase();
  return t ? gewerke.find((g) => !g.geloescht_am && g.name.toLowerCase() === t)?.id ?? null : null;
};

/**
 * Stabile Kennung gegen Doppelungen: extern_id der Ablage, sonst Prüfsumme aus Kernfeldern, Dateiinhalt und
 * (beim Excel-Import) Blatt + Zeilennummer – zwei verschiedene „Rechnung.pdf“ oder zwei gleiche Bons kollidieren so nicht.
 */
export function externId(typ, e) {
  if (e.extern_id) return `${e.extern_id}`;
  const teile = [typ, datum(e.datum), text(e.firma), zahl(e.betrag), text(e.gegenstand), text(e.partei).toLowerCase(), text(e.dokument).toLowerCase(), e.dateiHash, e.zeile];
  return `${typ}:${createHash('sha1').update(teile.map((x) => `${x ?? ''}`).join('|')).digest('hex').slice(0, 20)}`;
}

/** Rohdaten (JSON der Ablage oder Excel-Zeile) → Datenbankzeile. */
export function normalisiere(typ, e, { gewerke = [], namen = {} } = {}) {
  const basis = {
    datum: datum(e.datum), firma: text(e.firma), gegenstand: text(e.gegenstand),
    gewerk_id: e.gewerk_id ?? gewerkFinden(gewerke, e.gewerk), partei: partei(e.partei, namen),
    betrag: zahl(e.betrag) ?? 0, lohnanteil: zahl(e.lohnanteil), notiz: text(e.notiz) || null,
    geprueft: e.geprueft == null ? false : jaNein(e.geprueft), extern_id: externId(typ, e),
  };
  if (typ === 'angebot') {
    const s = text(e.status);
    return { ...basis, status: STATUS.find((x) => x.toLowerCase() === s.toLowerCase()) ?? 'Angebot' };
  }
  const a = text(e.art);
  // Haken zur Ausbauverpflichtung wie Migration 0011: eltern → ja, wir → nein, gemeinsam → wie das Gewerk;
  // von den Eltern selbst bezahlt oder Erwerb → nie.
  const von = bezahltVon(e.bezahlt_von, namen);
  const erwerb = gewerke.find((g) => g.id === basis.gewerk_id)?.bereich === 'Erwerb';
  const zurVerpflichtung = von === 'eltern' || erwerb ? false : { eltern: true, wir: false }[basis.partei] ?? null;
  return {
    ...basis, art: ARTEN.find((x) => x.toLowerCase() === a.toLowerCase()) ?? (/bon|quittung|kassen/i.test(a) ? 'Bon' : 'Rechnung'),
    foerderfaehig: jaNein(e.foerderfaehig), bezahlt_von: von, zur_verpflichtung: zurVerpflichtung,
    faellig_am: datum(e.faellig_am), skonto_bis: datum(e.skonto_bis), betrag_skonto: zahl(e.betrag_skonto), bezahlt_am: datum(e.bezahlt_am),
  };
}

export function belegSchluessel(dateiname, jahr = new Date().getFullYear()) {
  return `belege/${jahr}/${randomUUID()}-${safeName(dateiname) || 'beleg'}`;
}

/**
 * Speichert einen Eintrag. Gibt es die extern_id schon, bleibt der vorhandene Eintrag unangetastet
 * (in der App geprüfte/korrigierte Werte werden nicht überschrieben), außer aktualisieren = true.
 * datei = { name, bytes } wird nach R2 hochgeladen, wenn der Eintrag noch kein Dokument hat.
 */
export async function speichere({ db, storage, typ, roh, datei = null, gewerke, namen, vorhandene = null, aktualisieren = false }) {
  const tabelle = typ === 'angebot' ? 'kosten_angebote' : 'kosten_belege';
  if (datei && !roh.extern_id && !roh.zeile) roh = { ...roh, dateiHash: createHash('sha1').update(datei.bytes).digest('hex') };
  const zeile = normalisiere(typ, roh, { gewerke, namen });
  const liste = vorhandene ?? await db.list(tabelle);
  const alt = liste.find((x) => x.extern_id === zeile.extern_id);
  if (alt && !aktualisieren && (alt.dokument_key || !datei)) return { status: 'vorhanden', id: alt.id };
  let dok = {};
  if (datei && !alt?.dokument_key) {
    const key = belegSchluessel(datei.name, Number((zeile.datum ?? '').slice(0, 4)) || undefined);
    const endung = datei.name.split('.').pop().toLowerCase();
    await storage.put(key, datei.bytes, MIME[endung] ?? 'application/octet-stream');
    dok = { dokument_key: key, dokument_name: datei.name };
  }
  if (alt) {
    const patch = aktualisieren ? { ...zeile, ...dok } : dok;
    delete patch.geprueft; // Prüfstatus gehört der App
    const r = await db.update(tabelle, alt.id, patch);
    return { status: 'aktualisiert', id: r.id };
  }
  const r = await db.insert(tabelle, { ...zeile, ...dok });
  liste.push(r);
  return { status: 'neu', id: r.id };
}

/** Anzeigenamen der Parteien aus den Einstellungen. */
export async function parteiNamen(db) {
  const e = await db.list('kosten_einstellungen');
  const g = (k) => { const w = e.find((x) => x.schluessel === k)?.wert; return typeof w === 'string' ? w : undefined; };
  return { wir: g('name_wir'), eltern: g('name_eltern') };
}
