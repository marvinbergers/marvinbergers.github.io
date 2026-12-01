// Archiv: Kosten als Excel-Datei (nur Werte, keine Formeln) – lesbar ohne die App, auch für den Steuerberater.
import ExcelJS from 'exceljs';
import { rechne, einstellungen as leseEinst, belegBetrag } from '../../bautagebuch/js/lib/kosten.js';

const EUR = '#,##0.00 "€"';
const n = (v) => (v == null || v === '' ? null : Number(v));
const d = (v) => (v ? new Date(`${`${v}`.slice(0, 10)}T00:00:00Z`) : null);

function blatt(wb, name, spalten, zeilen) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = spalten.map(([header, key, art]) => ({ header, key, width: art === 'text' ? 28 : 14, style: art === 'eur' ? { numFmt: EUR } : art === 'datum' ? { numFmt: 'dd.mm.yyyy' } : {} }));
  ws.getRow(1).font = { bold: true };
  for (const z of zeilen) ws.addRow(z);
  return ws;
}

export async function kostenArbeitsmappe({ gewerke = [], angebote = [], belege = [], einstellungen = [], stand = new Date() }) {
  const aktiv = (l) => l.filter((x) => !x.geloescht_am);
  const g = aktiv(gewerke); const a = aktiv(angebote); const b = aktiv(belege);
  const e = leseEinst(einstellungen);
  const r = rechne({ gewerke: g, angebote: a, belege: b, einstellungen: e });
  const P = { wir: e.name_wir, eltern: e.name_eltern, gemeinsam: 'gemeinsam' };
  const gName = new Map(g.map((x) => [x.id, x.name]));
  const wb = new ExcelJS.Workbook();
  wb.created = stand;

  const ue = wb.addWorksheet('Übersicht');
  ue.columns = [{ width: 34 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 16 }, { width: 12 }];
  ue.addRow(['Baukosten – Archiv']).font = { bold: true, size: 14 };
  ue.addRow(['Stand', stand]).getCell(2).numFmt = 'dd.mm.yyyy';
  ue.addRow(['Alle Beträge brutto. Prognose = Auftrag, sonst Angebot, sonst Budget, mindestens das Abgerechnete.']);
  ue.addRow([]);
  const kopf = (werte) => { const z = ue.addRow(werte); z.font = { bold: true }; };
  const zeile = (werte) => { const z = ue.addRow(werte); for (let i = 2; i <= 6; i++) z.getCell(i).numFmt = EUR; z.getCell(7).numFmt = '0%'; };
  kopf(['Gesamt', 'Budget', 'Prognose', 'frei', 'abgerechnet', 'bezahlt', 'Prognose/Budget']);
  zeile(['gesamt', r.gesamt.budget, r.gesamt.prognose, r.gesamt.frei, r.gesamt.ist, r.gesamt.bezahlt, r.gesamt.quote]);
  ue.addRow([]);
  kopf(['Nach Topf', 'Budget', 'Prognose', 'frei', 'abgerechnet', 'bezahlt', 'Prognose/Budget']);
  for (const t of r.toepfe) zeile([t.name, t.budget, t.prognose, t.stufen.frei, t.ist, t.bezahlt, t.quote]);
  ue.addRow([]);
  kopf(['Nach Bereich', 'Budget', 'Prognose', 'frei', 'abgerechnet', 'bezahlt', 'Prognose/Budget']);
  for (const x of r.bereiche) zeile([x.name, x.budget, x.prognose, x.stufen.frei, x.ist, x.bezahlt, x.quote]);
  ue.addRow([]);
  kopf([`Ausbauverpflichtung ${e.name_eltern}`, 'Verpflichtung', 'von uns bezahlt', 'Prognose', 'selbst bezahlt', '', 'erfüllt']);
  zeile(['', r.verpflichtung.ziel, r.verpflichtung.vonUns, r.verpflichtung.prognose, r.verpflichtung.selbst, null, r.verpflichtung.erfuellt]);
  ue.addRow([]);
  kopf(['Steuer und Förderung', 'Betrag']);
  for (const [t, v] of [['Lohnanteile (bezahlt)', r.steuer.lohn], ['davon Renovierung Bestand', r.steuer.lohnBestand], ['förderfähige Kosten', r.steuer.foerder]]) ue.addRow([t, v]).getCell(2).numFmt = EUR;

  const gz = new Map(r.gewerke.map((x) => [x.id, x]));
  blatt(wb, 'Budget', [['Bereich', 'bereich', 'text'], ['Gewerk', 'name', 'text'], ['DIN 276', 'din276'], ['Eigenleistung', 'eigen'],
    [`Budget ${e.name_wir}`, 'bw', 'eur'], [`Budget ${e.name_eltern}`, 'be', 'eur'], ['Budget gemeinsam', 'bg', 'eur'], ['Budget gesamt', 'budget', 'eur'],
    ['beauftragt', 'vergeben', 'eur'], ['Prognose', 'prognose', 'eur'], ['abgerechnet', 'ist', 'eur'], ['bezahlt', 'bezahlt', 'eur'],
    ['Abweichung', 'abw', 'eur'], ['Ampel', 'ampel'], ['Quelle / Notiz', 'notiz', 'text']],
  g.map((x) => { const z = gz.get(x.id); return { bereich: x.bereich, name: x.name, din276: x.din276, eigen: x.eigenleistung ? 'ja' : '',
    bw: n(x.budget_wir), be: n(x.budget_eltern), bg: n(x.budget_gemeinsam), budget: z.budget, vergeben: z.vergeben, prognose: z.prognose,
    ist: z.ist, bezahlt: z.bezahlt, abw: z.abweichung, ampel: z.ampel, notiz: x.notiz }; }));

  blatt(wb, 'Angebote', [['Datum', 'datum', 'datum'], ['Firma', 'firma', 'text'], ['Gegenstand', 'gegenstand', 'text'], ['Gewerk', 'gewerk', 'text'],
    ['Partei', 'partei'], ['Betrag brutto', 'betrag', 'eur'], ['Lohnanteil', 'lohnanteil', 'eur'], ['Status', 'status'], ['geprüft', 'geprueft'],
    ['Dokument', 'dokument', 'text'], ['Notiz', 'notiz', 'text']],
  a.map((x) => ({ ...x, datum: d(x.datum), gewerk: gName.get(x.gewerk_id) ?? '', partei: P[x.partei], betrag: n(x.betrag), lohnanteil: n(x.lohnanteil),
    geprueft: x.geprueft ? 'ja' : 'nein', dokument: x.dokument_name ?? '' })));

  blatt(wb, 'Belege', [['Datum', 'datum', 'datum'], ['Firma', 'firma', 'text'], ['Art', 'art'], ['Gegenstand', 'gegenstand', 'text'], ['Gewerk', 'gewerk', 'text'],
    ['Partei', 'partei'], ['Betrag brutto', 'betrag', 'eur'], ['wirksam', 'wirksam', 'eur'], ['Lohnanteil', 'lohnanteil', 'eur'], ['förderfähig', 'foerder'],
    ['bezahlt von', 'von'], ['fällig am', 'faellig', 'datum'], ['Skonto bis', 'skonto', 'datum'], ['Betrag mit Skonto', 'bskonto', 'eur'],
    ['bezahlt am', 'bezahlt', 'datum'], ['geprüft', 'geprueft'], ['Dokument', 'dokument', 'text'], ['Notiz', 'notiz', 'text']],
  b.map((x) => ({ ...x, datum: d(x.datum), gewerk: gName.get(x.gewerk_id) ?? '', partei: P[x.partei], betrag: n(x.betrag), wirksam: belegBetrag(x),
    lohnanteil: n(x.lohnanteil), foerder: x.foerderfaehig ? 'ja' : '', von: x.bezahlt_von === 'eltern' ? e.name_eltern : e.name_wir,
    faellig: d(x.faellig_am), skonto: d(x.skonto_bis), bskonto: n(x.betrag_skonto), bezahlt: d(x.bezahlt_am), geprueft: x.geprueft ? 'ja' : 'nein',
    dokument: x.dokument_name ?? '' })));

  const es = blatt(wb, 'Einstellungen', [['Einstellung', 'k', 'text'], ['Wert', 'v']], Object.entries(e).map(([k, v]) => ({ k, v })));
  es.getColumn(1).width = 30;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
