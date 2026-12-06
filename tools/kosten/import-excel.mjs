// Einmalige Übernahme der bisherigen Baukosten.xlsx in die App. Wiederholbar: Vorhandenes wird erkannt (extern_id).
// Aufruf: node tools/kosten/import-excel.mjs --datei "C:\...\Baukosten.xlsx" [--dokumente "C:\...\Haus Umbau"] [--probe]
//   --dokumente: Ordner, in dem die Rechnungs-/Angebots-PDFs liegen (wird rekursiv nach dem Dateinamen durchsucht).
//   --probe:     nur lesen und anzeigen, nichts schreiben.
//   --einstellungen: Töpfe/Flächen/Ampel aus der Excel-Datei auch dann übernehmen, wenn sie in der App schon geändert wurden.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';
import { verbinde, argument, schalter } from './verbindung.mjs';
import { wert, zahl, jaNein, speichere } from './eintrag.mjs';

const BEREICHE = ['Rohbau', 'Ausbau', 'Technik', 'Ausstattung', 'Nebenkosten', 'Erwerb'];
const klein = (v) => `${wert(v) ?? ''}`.trim().toLowerCase();

/** Liest ein Blatt als Liste von Objekten; Kopfzeile = erste Zeile, die alle Pflichtspalten enthält. */
function tabelle(blatt, pflicht) {
  if (!blatt) return { kopf: [], zeilen: [] };
  const rows = [];
  blatt.eachRow({ includeEmpty: false }, (row) => { const v = row.values.slice(1).map(wert); v.nr = row.number; rows.push(v); });
  const i = rows.findIndex((r) => pflicht.every((p) => r.some((c) => klein(c) === p.toLowerCase())));
  if (i < 0) return { kopf: [], zeilen: [] };
  const kopf = rows[i].map((c) => `${c ?? ''}`.trim());
  const zeilen = rows.slice(i + 1).map((r) => ({ ...Object.fromEntries(kopf.map((k, j) => [k, r[j] ?? null])), _nr: r.nr }))
    .filter((o) => Object.entries(o).some(([k, v]) => k !== '_nr' && v != null && `${v}`.trim() !== ''));
  return { kopf, zeilen };
}

/** Baukosten.xlsx → { namen, einstellungen, gewerke, angebote, belege } (noch ohne Datenbank). */
// Die alte Datei hatte drei Budgetspalten je Partei; die App rechnet nur noch mit der Summe (budget).
const budgets = (wir, eltern, gemeinsam) => ({ budget_wir: wir, budget_eltern: eltern, budget_gemeinsam: gemeinsam, budget: wir + eltern + gemeinsam });

export async function leseBaukosten(bytes) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(bytes);
  const blatt = (n) => wb.worksheets.find((w) => w.name.toLowerCase() === n.toLowerCase());

  // Parteinamen aus den Budgetspalten („Budget <Name>“, außer gemeinsam/gesamt)
  const budget = tabelle(blatt('Budget'), ['Bereich', 'Gewerk']);
  const parteiSpalten = budget.kopf.filter((k) => /^Budget /i.test(k) && !/gemeinsam|gesamt/i.test(k) && k.split(' ').length === 2);
  const namen = { wir: parteiSpalten[0]?.slice(7), eltern: parteiSpalten[1]?.slice(7) };

  const gewerke = budget.zeilen.filter((z) => BEREICHE.includes(`${z.Bereich}`.trim()) && `${z.Gewerk ?? ''}`.trim()).map((z, i) => ({
    bereich: `${z.Bereich}`.trim(), name: `${z.Gewerk}`.trim(), din276: z['DIN 276'] != null ? `${z['DIN 276']}` : null,
    eigenleistung: jaNein(z.Eigenleistung),
    ...budgets(zahl(z[parteiSpalten[0]]) ?? 0, zahl(z[parteiSpalten[1]]) ?? 0, zahl(z['Budget gemeinsam']) ?? 0),
    notiz: z['Quelle / Notiz'] ? `${z['Quelle / Notiz']}` : null, sortierung: i + 1,
    extern_id: `xlsx:gewerk:${`${z.Bereich}`.trim()}|${`${z.Gewerk}`.trim()}`.toLowerCase(),
  }));

  const ang = tabelle(blatt('Angebote'), ['Firma', 'Status']).zeilen.filter((z) => z.Firma || zahl(z['Betrag brutto']));
  const angebote = ang.map((z) => ({
    datum: z.Datum, firma: z.Firma, gegenstand: z.Gegenstand, gewerk: z.Gewerk, partei: z.Partei, betrag: z['Betrag brutto'],
    lohnanteil: z.Lohnanteil, status: z.Status, geprueft: z['geprüft'] ?? true, dokument: z.Dokument, notiz: z.Notiz, zeile: `Angebote:${z._nr}`,
  }));
  const bel = tabelle(blatt('Belege'), ['Firma', 'Art']).zeilen.filter((z) => z.Firma || zahl(z['Betrag brutto']));
  const belege = bel.map((z) => ({
    datum: z.Datum, firma: z.Firma, art: z.Art, gegenstand: z.Gegenstand, gewerk: z.Gewerk, partei: z.Partei, betrag: z['Betrag brutto'],
    lohnanteil: z.Lohnanteil, foerderfaehig: z['förderfähig'], bezahlt_von: z['bezahlt von'], faellig_am: z['fällig am'],
    skonto_bis: z['Skonto bis'], betrag_skonto: z['Betrag mit Skonto'], bezahlt_am: z['bezahlt am'], geprueft: z['geprüft'] ?? true,
    dokument: z.Dokument, notiz: z.Notiz, zeile: `Belege:${z._nr}`,
  }));

  // Einstellungen: Zeilen „Bezeichnung | Wert“
  const einstellungen = { name_wir: namen.wir, name_eltern: namen.eltern };
  const es = blatt('Einstellungen');
  es?.eachRow((row) => {
    const [a, b] = row.values.slice(1, 3).map(wert);
    const k = klein(a); const v = zahl(b);
    if (v == null) return;
    if (k === 'budget gesamt') einstellungen.budget_gesamt = v;
    else if (k === 'topf erwerb') einstellungen.topf_erwerb = v;
    else if (namen.wir && k === `topf ${namen.wir}`.toLowerCase()) einstellungen.topf_wir = v;
    else if (namen.eltern && k === `topf ${namen.eltern}`.toLowerCase()) einstellungen.topf_eltern = v;
    else if (namen.wir && k.startsWith(`wohnfläche ${namen.wir}`.toLowerCase())) einstellungen.flaeche_wir = v;
    else if (namen.eltern && k.startsWith(`wohnfläche ${namen.eltern}`.toLowerCase())) einstellungen.flaeche_eltern = v;
    else if (k === 'ampel gelb ab') einstellungen.ampel_gelb = v;
    else if (k === 'ampel rot ab') einstellungen.ampel_rot = v;
    else if (k.startsWith('ausbauverpflichtung')) einstellungen.verpflichtung_eltern = v;
  });
  return { namen, einstellungen, gewerke, angebote, belege };
}

/** Dateiname → Pfad, rekursiv (für --dokumente). Mehrfach vorhandene Namen → null (nicht eindeutig, wird nicht angehängt). */
export function dateiIndex(ordner) {
  const m = new Map();
  const lauf = (d) => { for (const n of readdirSync(d)) { const p = join(d, n); try { if (statSync(p).isDirectory()) lauf(p); else { const k = n.toLowerCase(); m.set(k, m.has(k) ? null : p); } } catch {} } };
  if (ordner) lauf(ordner);
  return m;
}

/** Schreibt die gelesenen Daten in die Datenbank. Gibt eine Zusammenfassung zurück. */
export async function importiere({ db, storage, daten, dateien = new Map(), lies = (p) => readFileSync(p), log = () => {}, einstellungenUeberschreiben = false }) {
  const stat = { gewerke: { neu: 0, vorhanden: 0 }, angebote: { neu: 0, vorhanden: 0, aktualisiert: 0 }, belege: { neu: 0, vorhanden: 0, aktualisiert: 0 }, ohneGewerk: [], ohneDokument: [] };
  // Einstellungen nur beim ersten Mal (noch Standardwert) – in der App geänderte Werte bleiben, außer --einstellungen.
  const STANDARD = { name_wir: 'Wir', name_eltern: 'Eltern', budget_gesamt: 0, topf_wir: 0, topf_eltern: 0, topf_erwerb: 0, flaeche_wir: 1, flaeche_eltern: 1, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 0 };
  const jetzt = new Map((await db.list('kosten_einstellungen')).map((x) => [x.schluessel, x.wert]));
  for (const [schluessel, w] of Object.entries(daten.einstellungen)) {
    if (w == null) continue;
    const alt = jetzt.get(schluessel);
    if (einstellungenUeberschreiben || alt == null || alt === STANDARD[schluessel]) await db.upsertEinstellung(schluessel, w);
  }
  const gewerke = await db.list('kosten_gewerke');
  for (const g of daten.gewerke) {
    if (gewerke.some((x) => x.extern_id === g.extern_id)) { stat.gewerke.vorhanden++; continue; }
    gewerke.push(await db.insert('kosten_gewerke', g)); stat.gewerke.neu++;
  }
  for (const [typ, liste, tab] of [['angebot', daten.angebote, 'angebote'], ['beleg', daten.belege, 'belege']]) {
    const vorhandene = await db.list(typ === 'angebot' ? 'kosten_angebote' : 'kosten_belege');
    for (const roh of liste) {
      const k = roh.dokument ? `${roh.dokument}`.trim().toLowerCase() : null;
      const pfad = k ? dateien.get(k) : null;
      if (k && !pfad && dateien.size) stat.ohneDokument.push(`${roh.dokument}${dateien.has(k) ? ' (Name mehrfach vorhanden)' : ''}`);
      const datei = pfad ? { name: `${roh.dokument}`.trim(), bytes: lies(pfad) } : null;
      const r = await speichere({ db, storage, typ, roh, datei, gewerke, namen: daten.namen, vorhandene });
      stat[tab][r.status]++;
      if (roh.gewerk && !gewerke.some((g) => g.name.toLowerCase() === `${roh.gewerk}`.trim().toLowerCase())) stat.ohneGewerk.push(`${roh.gewerk}`);
    }
  }
  log(JSON.stringify(stat, null, 1));
  return stat;
}

async function main() {
  const pfad = argument('datei');
  if (!pfad) { console.error('Aufruf: node tools/kosten/import-excel.mjs --datei <Baukosten.xlsx> [--dokumente <Ordner>] [--probe]'); process.exit(2); }
  const daten = await leseBaukosten(readFileSync(pfad));
  console.log(`Gelesen: ${daten.gewerke.length} Gewerke, ${daten.angebote.length} Angebote, ${daten.belege.length} Belege.`);
  console.log(`Parteien: ${daten.namen.wir} / ${daten.namen.eltern}`);
  console.log('Einstellungen:', daten.einstellungen);
  if (schalter('probe')) return;
  const { db, storage } = await verbinde();
  const dateien = dateiIndex(argument('dokumente'));
  await importiere({ db, storage, daten, dateien, log: console.log, einstellungenUeberschreiben: schalter('einstellungen') });
  console.log('Fertig. Jetzt die alte Datei umbenennen, z. B. in „Baukosten (bis 2026-12, Archiv).xlsx“.');
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
