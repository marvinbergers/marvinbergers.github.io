// Eingabeformulare und Listen für Kosten: Angebote, Belege, Gewerke, Einstellungen.
import { html } from '../vendor/htm.js';
import { useState, useEffect, useRef } from '../vendor/preact.js';
import { BEREICHE, STATUS, ARTEN, formatEuro, datumDe, belegBetrag } from '../lib/kosten.js';
import { safeName } from '../lib/keys.js';
import { Symbol } from './symbole.js';
import { Bestaetigung } from './Bestaetigung.js';

/** „1.234,56“ / „1234.5“ / „1234“ → Zahl; leer → null. */
export function zahlLesen(s) {
  const t = `${s ?? ''}`.trim().replace(/\s|€/g, '');
  if (!t) return null;
  // Deutsch: Punkt = Tausender, Komma = Dezimal. „5.000“ ist fünftausend, „1234.5“ (ohne Komma, kein 3er-Block) bleibt Dezimal.
  const norm = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^-?[1-9]\d{0,2}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t;
  const n = Number(norm);
  return Number.isFinite(n) ? n : NaN;
}
/** Betrag mit echtem Minuszeichen. */
export const euroMitVorzeichen = (v) => `${v < -0.5 ? '−' : ''}${formatEuro(Math.abs(v))}`;

// Was-wäre-wenn bleibt über Seitenwechsel erhalten (die Kosten-Seite wird bei jedem Wechsel neu aufgebaut).
const SIM = 'bautagebuch-kosten-sim';
const SIM_LEER = { verschiebungen: [], tipps: [] };
export const simLesen = () => { try { return { ...SIM_LEER, ...JSON.parse(sessionStorage.getItem(SIM) ?? '{}') }; } catch { return { ...SIM_LEER }; } };
export const simSchreiben = (s) => { try { if (s) sessionStorage.setItem(SIM, JSON.stringify(s)); else sessionStorage.removeItem(SIM); } catch {} };

/** Neueste zuerst (Datum, dann Anlage). */
export const neuSortiert = (rows) => [...rows].sort((a, b) => `${b.datum ?? ''}`.localeCompare(`${a.datum ?? ''}`) || `${b.erstellt_am ?? ''}`.localeCompare(`${a.erstellt_am ?? ''}`));
const zahlZeigen = (v) => (v == null || v === '' ? '' : `${Number(v)}`.replace('.', ','));

/**
 * Allgemeines Formular. felder: [{ name, label, typ: text|zahl|datum|auswahl|check|lang|dreifach, optionen: [[wert, text]], zeigen?: (werte) => bool, standard? }]
 * zeigen: Feld nur unter dieser Bedingung (sonst gespeichert als null, Pflicht entfällt).
 * dreifach: Auswahl „wie vorgegeben / ja / nein“ → null / true / false.
 * ohneRueckfrage: „Löschen“ ruft onDelete sofort; die Rückfrage zeigt dann der Aufrufer (z. B. außerhalb eines Pop-ups).
 * id: Formular-Id; dann steht „Speichern“ außerhalb (Kopf des Pop-ups, <button form=id>).
 * vorschlag: erkannte Werte (Beleg-Erkennung); füllen nur Felder, die der Mensch noch nicht angefasst hat, und markieren sie.
 */
const anfang = (f, v) => (f.typ === 'zahl' ? zahlZeigen(v) : f.typ === 'dreifach' ? (v == null ? '' : `${!!v}`) : v ?? f.standard ?? (f.typ === 'check' ? false : ''));
export function Formular({ titel, felder, wert = {}, onSave, onCancel, onDelete, extra = null, nurLesen = false, ohneRueckfrage = false, vorschlag = null, id = null }) {
  const [w, setW] = useState(() => Object.fromEntries(felder.map((f) => [f.name, anfang(f, wert[f.name])])));
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [frage, setFrage] = useState(false);
  const beruehrt = useRef(new Set());
  const [erkannt, setErkannt] = useState(() => new Set());
  const set = (k, v) => {
    beruehrt.current.add(k);
    if (erkannt.has(k)) setErkannt(new Set([...erkannt].filter((x) => x !== k)));
    setW({ ...w, [k]: v });
  };
  useEffect(() => {
    if (!vorschlag) return;
    const neu = {};
    for (const f of felder) if (vorschlag[f.name] != null && !beruehrt.current.has(f.name)) neu[f.name] = anfang(f, vorschlag[f.name]);
    setW((alt) => ({ ...alt, ...neu }));
    setErkannt(new Set(Object.keys(neu)));
  }, [vorschlag]);
  async function speichern(e) {
    e?.preventDefault?.();
    if (laeuft) return;
    const daten = {};
    for (const f of felder) {
      if (f.zeigen && !f.zeigen(w)) { daten[f.name] = null; continue; }
      let v = w[f.name];
      if (f.typ === 'zahl') { v = zahlLesen(v); if (Number.isNaN(v)) { setFehler(`${f.label}: keine gültige Zahl`); return; } }
      else if (f.typ === 'datum' || f.typ === 'auswahl') v = v || null;
      else if (f.typ === 'dreifach') v = v === '' || v == null ? null : v === 'true';
      else if (f.typ === 'text' || f.typ === 'lang') v = `${v ?? ''}`.trim();
      if (f.pflicht && (v == null || v === '')) { setFehler(`${f.label} fehlt`); return; }
      daten[f.name] = v;
    }
    setLaeuft(true); setFehler('');
    try { await onSave(daten); } catch (err) { setFehler(`Speichern fehlgeschlagen: ${err.message ?? err}`); setLaeuft(false); }
  }
  return html`<form class="karte k-formular" id=${id ?? undefined} onSubmit=${speichern}>
    ${titel && html`<h3>${titel}</h3>`}
    <div class="k-felder">
      ${felder.filter((f) => !f.zeigen || f.zeigen(w)).map((f) => html`<label class=${`k-feld${f.typ === 'lang' ? ' breit' : ''}${f.typ === 'check' ? ' check' : ''}${erkannt.has(f.name) ? ' erkannt' : ''}`}>
        ${f.typ === 'check'
          ? html`<input type="checkbox" name=${f.name} role="switch" checked=${!!w[f.name]} disabled=${nurLesen} onChange=${(e) => set(f.name, e.target.checked)} /> <span>${f.label}</span>`
          : html`<span>${f.label}</span>
            ${f.typ === 'auswahl' || f.typ === 'dreifach'
              ? html`<select name=${f.name} value=${w[f.name] ?? ''} disabled=${nurLesen} onChange=${(e) => set(f.name, e.target.value)}>
                  ${f.typ === 'auswahl' && (!f.pflicht ? html`<option value="">–</option>` : !w[f.name] && html`<option value="" disabled>bitte wählen</option>`)}
                  ${(f.typ === 'dreifach' ? [['', f.leer ?? 'wie vorgegeben'], ['true', 'ja'], ['false', 'nein']] : f.optionen).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>`
              : f.typ === 'lang'
                ? html`<textarea name=${f.name} value=${w[f.name]} disabled=${nurLesen} onInput=${(e) => set(f.name, e.target.value)}></textarea>`
                : html`<input name=${f.name} type=${f.typ === 'datum' ? 'date' : 'text'} inputmode=${f.typ === 'zahl' ? 'decimal' : undefined}
                    value=${w[f.name]} disabled=${nurLesen} onInput=${(e) => set(f.name, e.target.value)} />`}`}
      </label>`)}
    </div>
    ${extra}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <div class="knopfgitter klein k-form-knoepfe">
      ${!nurLesen && !id && html`<button class="primaer" type="submit" disabled=${laeuft}>Speichern</button>`}
      ${onCancel && html`<button type="button" onClick=${onCancel}>${nurLesen ? 'Schließen' : 'Abbrechen'}</button>`}
      ${onDelete && !nurLesen && html`<button type="button" class="k-loeschen" onClick=${() => (ohneRueckfrage ? onDelete() : setFrage(true))}>Löschen</button>`}
    </div>
    ${frage && html`<${Bestaetigung} titel="In den Papierkorb?" text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setFrage(false)} onJa=${() => { setFrage(false); onDelete(); }} />`}
  </form>`;
}

const gewerkOptionen = (gewerke) => [...gewerke].sort((a, b) => BEREICHE.indexOf(a.bereich) - BEREICHE.indexOf(b.bereich) || (a.sortierung ?? 0) - (b.sortierung ?? 0) || a.name.localeCompare(b.name))
  .map((g) => [g.id, `${g.bereich} · ${g.name}`]);

export function angebotFelder(gewerke) {
  return [
    { name: 'datum', label: 'Datum', typ: 'datum' },
    { name: 'firma', label: 'Firma', typ: 'text', pflicht: true },
    { name: 'gegenstand', label: 'Gegenstand', typ: 'text' },
    { name: 'gewerk_id', label: 'Gewerk', typ: 'auswahl', optionen: gewerkOptionen(gewerke) },
    { name: 'betrag', label: 'Betrag brutto (€)', typ: 'zahl', pflicht: true },
    { name: 'lohnanteil', label: 'Lohnanteil (€)', typ: 'zahl' },
    { name: 'status', label: 'Status', typ: 'auswahl', pflicht: true, optionen: STATUS.map((s) => [s, s]) },
    { name: 'geprueft', label: 'geprüft', typ: 'check' },
    { name: 'notiz', label: 'Notiz', typ: 'lang' },
  ];
}

export function belegFelder(gewerke, angebote = []) {
  return [
    { name: 'datum', label: 'Datum', typ: 'datum' },
    { name: 'firma', label: 'Firma', typ: 'text', pflicht: true },
    { name: 'art', label: 'Art', typ: 'auswahl', pflicht: true, optionen: ARTEN.map((a) => [a, a]) },
    { name: 'gegenstand', label: 'Gegenstand', typ: 'text' },
    { name: 'gewerk_id', label: 'Gewerk', typ: 'auswahl', optionen: gewerkOptionen(gewerke) },
    { name: 'betrag', label: 'Betrag brutto (€)', typ: 'zahl', pflicht: true },
    { name: 'lohnanteil', label: 'Lohnanteil (€)', typ: 'zahl' },
    { name: 'faellig_am', label: 'fällig am', typ: 'datum' },
    { name: 'skonto_bis', label: 'Skonto bis', typ: 'datum' },
    { name: 'betrag_skonto', label: 'Betrag mit Skonto (€)', typ: 'zahl' },
    { name: 'bezahlt_am', label: 'bezahlt am', typ: 'datum' },
    { name: 'angebot_id', label: 'zu Angebot', typ: 'auswahl', optionen: angebote.map((a) => [a.id, `${a.firma} · ${a.status} · ${formatEuro(Number(a.betrag))}`]) },
    { name: 'zur_verpflichtung', label: 'zählt zur Ausbauverpflichtung', typ: 'dreifach', leer: 'wie beim Gewerk' },
    { name: 'foerderfaehig', label: 'förderfähig', typ: 'check' },
    { name: 'geprueft', label: 'geprüft', typ: 'check' },
    { name: 'notiz', label: 'Notiz', typ: 'lang' },
  ];
}

export const STATUS_TEXT = { eingeplant: 'eingeplant', optional: 'optional / später', enthalten: 'enthalten in …' };

/** gewerke/eigeneId: für „enthalten in …“ (alle anderen Gewerke). */
export function gewerkFelder(gewerke = [], eigeneId = null) {
  const andere = gewerke.filter((g) => g.id !== eigeneId).sort((a, b) => `${a.name}`.localeCompare(`${b.name}`, 'de'));
  return [
    { name: 'bereich', label: 'Bereich', typ: 'auswahl', pflicht: true, optionen: BEREICHE.map((b) => [b, b]) },
    { name: 'name', label: 'Name', typ: 'text', pflicht: true },
    { name: 'din276', label: 'DIN 276', typ: 'text' },
    { name: 'budget', label: 'Budget (€)', typ: 'zahl' },
    { name: 'status', label: 'Status', typ: 'auswahl', pflicht: true, standard: 'eingeplant', optionen: Object.entries(STATUS_TEXT) },
    { name: 'enthalten_in', label: 'enthalten in', typ: 'auswahl', pflicht: true, zeigen: (w) => w.status === 'enthalten',
      optionen: andere.map((g) => [g.id, g.name]) },
    { name: 'eigenleistung', label: 'Eigenleistung (Budget nur Material)', typ: 'check' },
    { name: 'zur_verpflichtung', label: 'zählt zur Ausbauverpflichtung', typ: 'check' },
    { name: 'notiz', label: 'Quelle / Notiz', typ: 'lang' },
  ];
}

export const zuschussFelder = () => [
  { name: 'datum', label: 'Datum', typ: 'datum' },
  { name: 'betrag', label: 'Betrag (€)', typ: 'zahl', pflicht: true },
  { name: 'notiz', label: 'Notiz', typ: 'text' },
];

export const EINSTELLUNG_FELDER = [
  { name: 'budget_gesamt', label: 'Budget gesamt (€)', typ: 'zahl', pflicht: true },
  { name: 'zuschuss_moeglich', label: 'Möglicher Zuschuss (€)', typ: 'zahl' },
  { name: 'ampel_gelb', label: 'Ampel gelb ab (1 = 100 %)', typ: 'zahl', pflicht: true },
  { name: 'ampel_rot', label: 'Ampel rot ab (1,1 = 110 %)', typ: 'zahl', pflicht: true },
  { name: 'verpflichtung_eltern', label: 'Ausbauverpflichtung (€)', typ: 'zahl' },
  { name: 'name_eltern', label: 'Ausbauverpflichtung gegenüber', typ: 'text', pflicht: true },
];

/** Datei an einen Beleg/ein Angebot hängen: lädt nach belege/JJJJ/…, gibt Schlüssel und Namen zurück. */
export async function dateiHochladen(api, datei, now = new Date()) {
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`;
  const name = safeName(datei.name) || 'beleg';
  const key = `belege/${now.getFullYear()}/${id}-${name}`;
  await api.put(key, datei, datei.type || 'application/octet-stream');
  return { dokument_key: key, dokument_name: datei.name };
}

export function DokumentKnopf({ api, eintrag }) {
  if (!eintrag?.dokument_key) return null;
  return html`<button type="button" class="link" onClick=${async () => {
    const fenster = window.open('', '_blank');
    const url = await api.url(eintrag.dokument_key);
    if (fenster) fenster.location = url; else location.href = url;
  }}><${Symbol} name="dokument" size=${18} /> ${eintrag.dokument_name || 'Beleg ansehen'}</button>`;
}

/** Zeile einer Beleg-/Angebotsliste. nachtrag: Beleg gehört zu einem Nachtrag-Angebot. */
export function EintragZeile({ eintrag, typ, gewerkName, onWahl, nachtrag = false }) {
  const betrag = typ === 'beleg' ? belegBetrag(eintrag) : Number(eintrag.betrag);
  const status = typ === 'beleg'
    ? (eintrag.bezahlt_am ? `bezahlt ${datumDe(eintrag.bezahlt_am)}` : eintrag.faellig_am ? `fällig ${datumDe(eintrag.faellig_am)}` : 'offen')
    : eintrag.status;
  return html`<button class="k-eintrag" data-eintrag=${eintrag.id} onClick=${() => onWahl(eintrag)}>
    <span class="k-e-kopf"><b>${eintrag.firma || '–'}</b><b>${formatEuro(betrag)}</b></span>
    <span class="k-e-unter">${eintrag.datum ? datumDe(eintrag.datum) : ''}${gewerkName ? ` · ${gewerkName}` : ''}</span>
    ${eintrag.gegenstand && html`<span class="k-e-unter">${eintrag.gegenstand}</span>`}
    <span class="k-chips">
      <span class="k-chip">${status}</span>
      ${nachtrag && html`<span class="k-chip nachtrag">Nachtrag</span>`}
      ${!eintrag.geprueft && html`<span class="k-chip warn">ungeprüft</span>`}
      ${eintrag.dokument_key && html`<span class="k-chip" title="mit Dokument"><${Symbol} name="dokument" size=${14} /></span>`}
    </span>
  </button>`;
}
