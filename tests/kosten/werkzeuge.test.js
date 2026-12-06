import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { leseBaukosten, importiere } from '../../tools/kosten/import-excel.mjs';
import { speichere, normalisiere, datum, zahl } from '../../tools/kosten/eintrag.mjs';
import { kostenArbeitsmappe } from '../../tools/kosten/xlsx.mjs';

// Nachbau der Struktur der früheren Baukosten.xlsx – mit erfundenen Namen und Zahlen.
async function beispielXlsx() {
  const wb = new ExcelJS.Workbook();
  const b = wb.addWorksheet('Budget');
  b.addRow(['Bereich', 'Gewerk', 'DIN 276', 'Eigenleistung', 'Budget Alpha', 'Budget Beta', 'Budget gemeinsam', 'Budget gesamt', 'Quelle / Notiz']);
  b.addRow(['Rohbau', 'Holzbau', '330', '', 20000, 15000, 0, { formula: 'E2+F2+G2', result: 35000 }, 'Berechnung']);
  b.addRow(['Ausbau', 'Maler', '340', 'ja', 0, 0, 0, 0, 'Eigenleistung']);
  b.addRow(['Nebenkosten', 'Architekt', '730', '', 0, 0, 7000, 7000, '']);
  const a = wb.addWorksheet('Angebote');
  a.addRow(['Datum', 'Firma', 'Gegenstand', 'Gewerk', 'Partei', 'Betrag brutto', 'Lohnanteil', 'Status', 'abgerechnet', 'geprüft', 'Dokument', 'Notiz']);
  a.addRow([new Date(Date.UTC(2026, 6, 31)), 'Holz GmbH', 'Wände', 'Holzbau', 'gemeinsam', 58000, null, 'Angebot', null, null, 'Holz.pdf', '']);
  const e = wb.addWorksheet('Belege');
  e.addRow(['Datum', 'Firma', 'Art', 'Gegenstand', 'Gewerk', 'Partei', 'Betrag brutto', 'Lohnanteil', 'förderfähig', 'bezahlt von', 'fällig am', 'Skonto bis', 'Betrag mit Skonto', 'bezahlt am', 'geprüft', 'Dokument', 'Notiz']);
  e.addRow(['11.08.2026', 'Plan AG', 'Abschlag', 'Entwurf', 'Architekt', 'gemeinsam', 5355, null, '', 'wir', null, null, null, null, null, 'RE1.pdf', '']);
  e.addRow(['15.10.2026', 'Gutachter', 'Rechnung', 'Gutachten', 'Architekt', 'gemeinsam', 1785, null, 'ja', 'Beta', null, null, null, '20.10.2026', null, '', '']);
  const s = wb.addWorksheet('Einstellungen');
  for (const r of [['Budget gesamt', 300000], ['Topf Alpha', 120000], ['Topf Beta', 150000], ['Topf Erwerb', 6000],
    ['Wohnfläche Alpha (m²)', 60], ['Wohnfläche Beta (m²)', 46], ['Ampel gelb ab', 1], ['Ampel rot ab', 1.1], ['Ausbauverpflichtung Anbau Beta', 150000]]) s.addRow(r);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

function fakeDb() {
  const t = { kosten_gewerke: [], kosten_angebote: [], kosten_belege: [], kosten_einstellungen: [] };
  let n = 0;
  return {
    t,
    list: async (x) => t[x].map((r) => ({ ...r })),
    insert: async (x, row) => { const r = { id: `id${++n}`, ...row }; t[x].push(r); return { ...r }; },
    update: async (x, id, p) => { const r = t[x].find((y) => y.id === id); Object.assign(r, p); return { ...r }; },
    upsertEinstellung: async (k, w) => { const r = t.kosten_einstellungen.find((y) => y.schluessel === k); if (r) r.wert = w; else t.kosten_einstellungen.push({ schluessel: k, wert: w }); },
  };
}

describe('Kostenregister: Haken zur Ausbauverpflichtung wie die Migration 0011', () => {
  const gewerke = [{ id: 'ga', name: 'Bad', bereich: 'Ausbau' }, { id: 'ge', name: 'Kaufpreis', bereich: 'Erwerb' }];
  const n = (e) => normalisiere('beleg', { firma: 'X', betrag: '10', ...e }, { gewerke });
  it('eltern → true, wir → false, gemeinsam → null (folgt dem Gewerk)', () => {
    expect(n({ partei: 'eltern', gewerk: 'Bad' }).zur_verpflichtung).toBe(true);
    expect(n({ partei: 'wir', gewerk: 'Bad' }).zur_verpflichtung).toBe(false);
    expect(n({ partei: 'gemeinsam', gewerk: 'Bad' }).zur_verpflichtung).toBeNull();
  });
  it('von den Eltern selbst bezahlt oder Erwerb → false', () => {
    expect(n({ partei: 'eltern', bezahlt_von: 'eltern', gewerk: 'Bad' }).zur_verpflichtung).toBe(false);
    expect(n({ partei: 'eltern', gewerk: 'Kaufpreis' }).zur_verpflichtung).toBe(false);
    expect(n({ partei: 'gemeinsam', gewerk: 'Kaufpreis' }).zur_verpflichtung).toBe(false);
  });
  it('Angebote bekommen keinen Haken', () => {
    expect(normalisiere('angebot', { firma: 'X', betrag: '1', partei: 'eltern' }, { gewerke })).not.toHaveProperty('zur_verpflichtung');
  });
});

describe('Hilfen', () => {
  it('Datum und Zahl', () => {
    expect(datum('11.08.2026')).toBe('2026-08-11');
    expect(datum(new Date(Date.UTC(2026, 6, 31)))).toBe('2026-07-31');
    expect(zahl('1.234,50 €')).toBe(1234.5);
    expect(zahl({ formula: 'x', result: 7 })).toBe(7);
  });
  it('Partei über Anzeigenamen, Status/Art normalisiert', () => {
    const z = normalisiere('beleg', { firma: 'X', betrag: '10', partei: 'Beta', bezahlt_von: 'beta', art: 'Kassenbon' }, { namen: { wir: 'Alpha', eltern: 'Beta' } });
    expect(z).toMatchObject({ partei: 'eltern', bezahlt_von: 'eltern', art: 'Bon', betrag: 10, geprueft: false, zur_verpflichtung: false });
  });
});

describe('Excel-Übernahme', () => {
  it('liest Gewerke, Angebote, Belege, Einstellungen und Parteinamen', async () => {
    const d = await leseBaukosten(await beispielXlsx());
    expect(d.namen).toEqual({ wir: 'Alpha', eltern: 'Beta' });
    expect(d.gewerke.map((g) => g.name)).toEqual(['Holzbau', 'Maler', 'Architekt']);
    expect(d.gewerke[1].eigenleistung).toBe(true);
    expect(d.gewerke[0]).toMatchObject({ budget_wir: 20000, budget_eltern: 15000, budget: 35000 });
    expect(d.gewerke[2].budget).toBe(7000);
    expect(d.einstellungen).toMatchObject({ budget_gesamt: 300000, topf_wir: 120000, topf_eltern: 150000, flaeche_eltern: 46, verpflichtung_eltern: 150000 });
    expect(d.angebote).toHaveLength(1);
    expect(d.belege).toHaveLength(2);
  });

  it('importiert, lädt Dokumente hoch und ist wiederholbar ohne Doppelungen', async () => {
    const daten = await leseBaukosten(await beispielXlsx());
    const db = fakeDb(); const hoch = [];
    const storage = { put: async (k) => hoch.push(k) };
    const dateien = new Map([['re1.pdf', '/x/RE1.pdf'], ['holz.pdf', '/x/Holz.pdf']]);
    await importiere({ db, storage, daten, dateien, lies: () => Buffer.from('pdf') });
    expect(db.t.kosten_gewerke).toHaveLength(3);
    expect(db.t.kosten_belege).toHaveLength(2);
    expect(db.t.kosten_belege[0]).toMatchObject({ datum: '2026-08-11', partei: 'gemeinsam', geprueft: true, dokument_name: 'RE1.pdf' });
    expect(db.t.kosten_belege[1]).toMatchObject({ bezahlt_von: 'eltern', bezahlt_am: '2026-10-20', foerderfaehig: true });
    expect(db.t.kosten_angebote[0].gewerk_id).toBe(db.t.kosten_gewerke[0].id);
    expect(hoch).toHaveLength(2);
    const zweit = await importiere({ db, storage, daten, dateien, lies: () => Buffer.from('pdf') });
    expect(db.t.kosten_gewerke).toHaveLength(3);
    expect(db.t.kosten_belege).toHaveLength(2);
    expect(zweit.belege.vorhanden).toBe(2);
    expect(hoch).toHaveLength(2);
  });
});

describe('Eintragen durch die Ablage', () => {
  it('neu → ungeprüft; nochmal → vorhanden, App-Korrekturen bleiben', async () => {
    const db = fakeDb(); const storage = { put: async () => {} };
    db.t.kosten_gewerke.push({ id: 'g1', name: 'Estrich' });
    const roh = { typ: 'beleg', firma: 'Baumarkt', betrag: '49,90', gewerk: 'estrich', dokument: 'bon.jpg' };
    const a = await speichere({ db, storage, typ: 'beleg', roh, datei: { name: 'bon.jpg', bytes: Buffer.from('x') }, gewerke: db.t.kosten_gewerke });
    expect(a.status).toBe('neu');
    expect(db.t.kosten_belege[0]).toMatchObject({ geprueft: false, gewerk_id: 'g1', betrag: 49.9 });
    expect(db.t.kosten_belege[0].dokument_key).toMatch(/^belege\/\d{4}\/.+-bon\.jpg$/);
    db.t.kosten_belege[0].betrag = 45; db.t.kosten_belege[0].geprueft = true;
    const b = await speichere({ db, storage, typ: 'beleg', roh, datei: { name: 'bon.jpg', bytes: Buffer.from('x') }, gewerke: db.t.kosten_gewerke });
    expect(b.status).toBe('vorhanden');
    expect(db.t.kosten_belege[0]).toMatchObject({ betrag: 45, geprueft: true });
  });
});

describe('Archiv-Excel', () => {
  it('schreibt Übersicht, Budget, Angebote, Belege, Einstellungen – ein Budget, ohne Parteien', async () => {
    const buf = await kostenArbeitsmappe({
      gewerke: [{ id: 'g1', bereich: 'Rohbau', name: 'Holzbau', budget: 1000, budget_wir: 7, zur_verpflichtung: true }],
      belege: [{ id: 'b1', gewerk_id: 'g1', partei: 'wir', betrag: 500, bezahlt_am: '2026-10-01', datum: '2026-09-30', firma: 'X' }],
      angebote: [{ id: 'a1', gewerk_id: 'g1', partei: 'wir', betrag: 900, status: 'beauftragt', firma: 'X' }],
      einstellungen: [{ schluessel: 'budget_gesamt', wert: 2000 }, { schluessel: 'verpflichtung_eltern', wert: 1000 }],
      zuschuesse: [{ id: 'z1', datum: '2026-11-01', betrag: 300, notiz: 'Rate' }],
      stand: new Date('2026-12-01T00:00:00Z'),
    });
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    expect(wb.worksheets.map((w) => w.name)).toEqual(['Übersicht', 'Budget', 'Angebote', 'Belege', 'Zuschüsse', 'Einstellungen']);
    const kopf = (n) => wb.getWorksheet(n).getRow(1).values.slice(1);
    expect(kopf('Budget')).toContain('Budget');
    expect(kopf('Budget')).toContain('zur Verpflichtung');
    expect(kopf('Budget').join('|')).not.toMatch(/gemeinsam|Partei/);
    expect(kopf('Belege').join('|')).not.toMatch(/Partei|bezahlt von/);
    expect(kopf('Angebote').join('|')).not.toMatch(/Partei/);
    const budget = wb.getWorksheet('Budget').getRow(2);
    expect(budget.getCell(kopf('Budget').indexOf('Budget') + 1).value).toBe(1000);
    expect(budget.getCell(kopf('Budget').indexOf('bezahlt') + 1).value).toBe(500);
    expect(wb.getWorksheet('Belege').getRow(2).getCell(2).value).toBe('X');
    expect(wb.getWorksheet('Zuschüsse').getRow(2).getCell(2).value).toBe(300);
    const texte = [];
    wb.getWorksheet('Übersicht').eachRow((r) => texte.push(r.getCell(1).value));
    expect(texte).not.toContain('Nach Topf');
    expect(texte).toContain('Finanzierung');
  });
});

describe('Kennungen', () => {
  it('zwei verschiedene „Rechnung.pdf“ werden beide gespeichert', async () => {
    const db = fakeDb(); const storage = { put: async () => {} };
    const roh = { typ: 'beleg', firma: 'A', betrag: 10, dokument: 'Rechnung.pdf' };
    await speichere({ db, storage, typ: 'beleg', roh, datei: { name: 'Rechnung.pdf', bytes: Buffer.from('eins') }, gewerke: [] });
    await speichere({ db, storage, typ: 'beleg', roh: { ...roh, firma: 'B', betrag: 20 }, datei: { name: 'Rechnung.pdf', bytes: Buffer.from('zwei') }, gewerke: [] });
    expect(db.t.kosten_belege).toHaveLength(2);
  });
  it('Excel-Import überschreibt in der App geänderte Einstellungen nicht', async () => {
    const daten = await leseBaukosten(await beispielXlsx());
    const db = fakeDb(); const storage = { put: async () => {} };
    await importiere({ db, storage, daten });
    db.t.kosten_einstellungen.find((x) => x.schluessel === 'topf_wir').wert = 999;
    await importiere({ db, storage, daten });
    expect(db.t.kosten_einstellungen.find((x) => x.schluessel === 'topf_wir').wert).toBe(999);
  });
});
