import { describe, it, expect } from 'vitest';
import * as K from '../../bautagebuch/js/lib/kosten.js';
import { rechne, belegBetrag, hinweise, abfluss, simuliere, budgetAenderungen, einstellungen, spartippsAnfrage } from '../../bautagebuch/js/lib/kosten.js';

const E = [['budget_gesamt', 100000], ['name_eltern', 'B']].map(([schluessel, wert]) => ({ schluessel, wert }));
const G = (id, bereich, budget = 0, extra = {}) => ({ id, name: id, bereich, budget, ...extra });

describe('Grundlagen', () => {
  it('keine Parteien mehr in der Rechnung', () => {
    expect(K.SEITEN).toBeUndefined();
    expect(K.anteilWir).toBeUndefined();
    expect(K.umlage).toBeUndefined();
  });
  it('Standardwerte, Prüfliste bleibt Liste', () => {
    const e = einstellungen([]);
    expect(e).toMatchObject({ budget_gesamt: 0, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 0, name_eltern: 'Eltern', zuschuss_moeglich: 0, verpflichtung_pruefen: [] });
    expect(einstellungen([{ schluessel: 'verpflichtung_pruefen', wert: ['b1', 'b2'] }]).verpflichtung_pruefen).toEqual(['b1', 'b2']);
    expect(einstellungen([{ schluessel: 'verpflichtung_pruefen', wert: '["b3"]' }]).verpflichtung_pruefen).toEqual(['b3']);
    expect(einstellungen([{ schluessel: 'verpflichtung_pruefen', wert: 'kaputt' }]).verpflichtung_pruefen).toEqual([]);
    expect(einstellungen([{ schluessel: 'zuschuss_moeglich', wert: '30000' }]).zuschuss_moeglich).toBe(30000);
  });
  it('Gutschrift negativ, Skonto nur bei rechtzeitiger Zahlung', () => {
    expect(belegBetrag({ betrag: 100, art: 'Gutschrift' })).toBe(-100);
    expect(belegBetrag({ betrag: 100, betrag_skonto: 97, skonto_bis: '2026-12-10', bezahlt_am: '2026-12-09' })).toBe(97);
    expect(belegBetrag({ betrag: 100, betrag_skonto: 97, skonto_bis: '2026-12-10', bezahlt_am: '2026-12-11' })).toBe(100);
    expect(belegBetrag({ betrag: 100, betrag_skonto: 97, skonto_bis: '2026-12-10' })).toBe(100);
  });
});

describe('Prognose je Gewerk', () => {
  it('Budget, sonst Angebot, sonst Auftrag; mindestens Ist; Vergleichsangebote zählen nicht', () => {
    const g = [G('holz', 'Rohbau', 40000)];
    let r = rechne({ gewerke: g, einstellungen: E });
    expect(r.gewerke[0].prognose).toBe(40000);
    r = rechne({ gewerke: g, einstellungen: E, angebote: [
      { gewerk_id: 'holz', betrag: 75000, status: 'Angebot' },
      { gewerk_id: 'holz', betrag: 60000, status: 'Vergleichsangebot' }] });
    expect(r.gewerke[0].prognose).toBe(75000);
    expect(r.gewerke[0].ampel).toBe('rot');
    r = rechne({ gewerke: g, einstellungen: E, angebote: [
      { gewerk_id: 'holz', betrag: 75000, status: 'Angebot' },
      { gewerk_id: 'holz', betrag: 38000, status: 'beauftragt' },
      { gewerk_id: 'holz', betrag: 1000, status: 'Nachtrag offen' }],
      belege: [{ gewerk_id: 'holz', betrag: 10000, bezahlt_am: '2026-11-01', geprueft: true }] });
    const h = r.gewerke[0];
    expect(h.prognose).toBe(39000);
    expect(h.stufen).toEqual({ bezahlt: 10000, beauftragt: 28000, geplant: 1000, frei: 1000 });
    expect(h.ampel).toBe('gruen');
    r = rechne({ gewerke: g, einstellungen: E, belege: [{ gewerk_id: 'holz', betrag: 50000 }] });
    expect(r.gewerke[0].prognose).toBe(50000);
  });
  it('Ampel ohne Budget: rot bei Prognose, sonst neutral', () => {
    const r = rechne({ gewerke: [G('a', 'Ausbau'), G('b', 'Ausbau')], einstellungen: E, belege: [{ gewerk_id: 'a', betrag: 10 }] });
    expect(r.gewerke.map((g) => g.ampel)).toEqual(['rot', 'neutral']);
  });
  it('Nachträge getrennt: Überschreitung = davon Nachtrag + echt', () => {
    const g = [G('x', 'Ausbau', 10000)];
    const r = rechne({ gewerke: g, einstellungen: E, angebote: [
      { gewerk_id: 'x', betrag: 11000, status: 'beauftragt' },
      { gewerk_id: 'x', betrag: 1500, status: 'Nachtrag beauftragt' },
      { gewerk_id: 'x', betrag: 500, status: 'Nachtrag offen' }] });
    const x = r.gewerke[0];
    expect(x.prognose).toBe(13000);
    expect(x.nachtrag).toBe(2000);
    expect(x.ueber).toEqual({ gesamt: 3000, davonNachtrag: 2000, echt: 1000 });
  });
  it('Nachtrag größer als Überschreitung: alles davon Nachtrag, nichts echt', () => {
    const r = rechne({ gewerke: [G('x', 'Ausbau', 10000)], einstellungen: E, angebote: [
      { gewerk_id: 'x', betrag: 8000, status: 'beauftragt' },
      { gewerk_id: 'x', betrag: 3000, status: 'Nachtrag offen' }] });
    expect(r.gewerke[0].ueber).toEqual({ gesamt: 1000, davonNachtrag: 1000, echt: 0 });
    const s = rechne({ gewerke: [G('y', 'Ausbau', 10000)], einstellungen: E, angebote: [{ gewerk_id: 'y', betrag: 2000, status: 'Nachtrag offen' }] });
    expect(s.gewerke[0].ueber).toEqual({ gesamt: 0, davonNachtrag: 0, echt: 0 });
  });
});

describe('Bereiche, Gesamt, Finanzierung', () => {
  const gewerke = [G('kueche', 'Ausstattung', 30000), G('bad', 'Ausbau', 28000), G('wp', 'Technik', 40000), G('notar', 'Erwerb', 5700)];
  it('Gesamt mit Offen und Reserve, keine Töpfe', () => {
    const r = rechne({ gewerke, einstellungen: E });
    expect(r.toepfe).toBeUndefined();
    expect(r.gesamt).toMatchObject({ budget: 100000, gewerkeBudget: 103700, prognose: 103700, offen: -3700, reserve: -3700, ampel: 'gelb' });
    expect(r.bereiche.map((b) => b.name)).toEqual(['Ausbau', 'Technik', 'Ausstattung', 'Erwerb']);
  });
  it('Finanzierung: der mögliche Zuschuss (erhalten oder nicht) deckt das Fehlende, höchstens bis zu seiner Höhe', () => {
    const e = [...E, { schluessel: 'zuschuss_moeglich', wert: 5000 }];
    let r = rechne({ gewerke, einstellungen: e, zuschuesse: [{ betrag: 2000 }] });
    expect(r.finanzierung).toEqual({ eigen: 100000, moeglich: 5000, erhalten: 2000, deckt: 3700 });
    r = rechne({ gewerke, einstellungen: e, zuschuesse: [{ betrag: 5000 }] });
    expect(r.finanzierung.deckt).toBe(3700);
    r = rechne({ gewerke, einstellungen: [...E, { schluessel: 'zuschuss_moeglich', wert: 1000 }] });
    expect(r.finanzierung.deckt).toBe(1000);
    r = rechne({ gewerke, einstellungen: E, zuschuesse: [{ betrag: 2000 }] }); // mehr erhalten als eingetragen
    expect(r.finanzierung.deckt).toBe(2000);
    r = rechne({ gewerke: [G('a', 'Ausbau', 1000)], einstellungen: e });
    expect(r.finanzierung.deckt).toBe(0);
  });
  it('Steuer', () => {
    const belege = [
      { gewerk_id: 'bad', betrag: 1000, bezahlt_am: '2026-11-01', lohnanteil: 300 },
      { gewerk_id: 'wp', betrag: 2500, bezahlt_am: '2026-11-01', foerderfaehig: true }];
    expect(rechne({ gewerke, belege, einstellungen: E }).steuer).toEqual({ lohn: 300, lohnBestand: 0, foerder: 2500 });
  });
});

describe('Ausbauverpflichtung', () => {
  const gewerke = [G('bad', 'Ausbau', 0, { zur_verpflichtung: true }), G('kueche', 'Ausstattung', 0)];
  const e = [...E, { schluessel: 'verpflichtung_eltern', wert: 10000 }, { schluessel: 'verpflichtung_pruefen', wert: ['b4'] }];
  it('Beleg-Haken überschreibt das Gewerk, null folgt ihm, nur bezahlte zählen', () => {
    const belege = [
      { id: 'b1', gewerk_id: 'bad', betrag: 1000, bezahlt_am: '2026-11-01', zur_verpflichtung: null },
      { id: 'b2', gewerk_id: 'bad', betrag: 400, bezahlt_am: '2026-11-01', zur_verpflichtung: false },
      { id: 'b3', gewerk_id: 'kueche', betrag: 2000, bezahlt_am: '2026-11-01', zur_verpflichtung: true },
      { id: 'b4', gewerk_id: 'kueche', betrag: 700, bezahlt_am: '2026-11-01', zur_verpflichtung: null },
      { id: 'b5', gewerk_id: 'bad', betrag: 900, zur_verpflichtung: true }];
    const v = rechne({ gewerke, belege, einstellungen: e }).verpflichtung;
    expect(v.ziel).toBe(10000);
    expect(v.erfuellt).toBe(3000);
    expect(v.anteil).toBeCloseTo(0.3);
    expect(v.pruefen.map((b) => b.id)).toEqual(['b4']);
  });
  it('entschiedene Belege fallen aus der Prüfliste', () => {
    const belege = [{ id: 'b4', gewerk_id: 'kueche', betrag: 700, bezahlt_am: '2026-11-01', zur_verpflichtung: true }];
    expect(rechne({ gewerke, belege, einstellungen: e }).verpflichtung.pruefen).toEqual([]);
  });
});

describe('Hinweise', () => {
  it('über Budget, Vergleichsangebot, Skonto, fällig, beweglich, Material, ungeprüft', () => {
    const gewerke = [G('holz', 'Rohbau', 10000), G('kueche', 'Ausstattung', 30000), G('maler', 'Ausbau', 0, { eigenleistung: true })];
    const angebote = [{ gewerk_id: 'holz', betrag: 20000, status: 'Angebot', geprueft: true }];
    const belege = [
      { id: 'b1', firma: 'X', betrag: 1000, betrag_skonto: 970, skonto_bis: '2026-12-05', faellig_am: '2026-12-20', gewerk_id: 'holz' },
      { id: 'b2', firma: 'Y', betrag: 500, faellig_am: '2026-11-20', gewerk_id: 'holz', geprueft: true }];
    const r = rechne({ gewerke, angebote, belege, einstellungen: E });
    const h = hinweise(r, { angebote, belege }, '2026-12-01');
    expect(h.map((x) => x.art)).toEqual(expect.arrayContaining(['ueber', 'vergleich', 'skonto', 'faellig', 'beweglich', 'material', 'ungeprueft']));
    expect(h.map((x) => x.art)).not.toContain('topf');
    expect(h[0].art).toBe('faellig');
    expect(h.find((x) => x.art === 'skonto').text).toContain('30 €');
  });
  it('Gesamt über Budget nennt den möglichen Zuschuss; Prüfliste wird Hinweis', () => {
    const e = [...E, { schluessel: 'zuschuss_moeglich', wert: 5000 }, { schluessel: 'verpflichtung_pruefen', wert: ['b1', 'b2'] }];
    const belege = [{ id: 'b1', gewerk_id: 'a', betrag: 1, geprueft: true }, { id: 'b2', gewerk_id: 'a', betrag: 1, geprueft: true }];
    const r = rechne({ gewerke: [G('a', 'Ausbau', 102000)], belege, einstellungen: e });
    const h = hinweise(r, { belege }, '2026-12-01');
    expect(h.find((x) => x.art === 'gesamt').text).toContain('Zuschuss könnte bis 2.000 € decken');
    expect(h.find((x) => x.art === 'verpflichtung').text).toBe('2 Belege prüfen: zählen sie zur Ausbauverpflichtung?');
  });
});

describe('Abfluss', () => {
  it('kumuliert bezahlt, Ausblick mit offenen Fälligkeiten', () => {
    const a = abfluss([
      { betrag: 100, bezahlt_am: '2026-10-01' }, { betrag: 50, bezahlt_am: '2026-10-01' }, { betrag: 20, bezahlt_am: '2026-11-01' },
      { betrag: 30, faellig_am: '2026-12-10' }, { betrag: 5, faellig_am: '2026-11-01' }], '2026-12-01');
    expect(a.punkte).toEqual([{ datum: '2026-10-01', summe: 150 }, { datum: '2026-11-01', summe: 170 }]);
    expect(a.ausblick).toEqual([{ datum: '2026-12-01', summe: 175 }, { datum: '2026-12-10', summe: 205 }]);
  });
});

describe('Was-wäre-wenn', () => {
  const gewerke = [G('kueche', 'Ausstattung', 30000), G('holz', 'Rohbau', 10000)];
  it('verschiebt Budget und ändert die Originale nicht', () => {
    const s = simuliere(gewerke, { verschiebungen: [{ von: 'kueche', nach: 'holz', betrag: 5000 }] });
    expect(s.gewerke.find((g) => g.id === 'kueche').budget).toBe(25000);
    expect(s.gewerke.find((g) => g.id === 'holz').budget).toBe(15000);
    expect(gewerke[0].budget).toBe(30000);
    expect(budgetAenderungen(gewerke, s.gewerke)).toEqual([{ id: 'kueche', patch: { budget: 25000 } }, { id: 'holz', patch: { budget: 15000 } }]);
  });
  it('Tipp senkt Budget; bei Angebot auch die Prognose – ohne Doppelabzug', () => {
    const angebote = [{ gewerk_id: 'holz', betrag: 20000, status: 'Angebot' }];
    const s = simuliere(gewerke, { tipps: [{ gewerk_id: 'holz', betrag: 3000 }, { gewerk_id: 'kueche', betrag: 4000 }] });
    const r = rechne({ gewerke: s.gewerke, angebote, einstellungen: E, abzuege: s.abzuege });
    expect(r.gewerke.find((g) => g.id === 'holz').prognose).toBe(17000);
    expect(r.gewerke.find((g) => g.id === 'kueche').prognose).toBe(26000);
  });
  it('Spartipps-Anfrage ohne Parteien', () => {
    const q = spartippsAnfrage(rechne({ gewerke, einstellungen: E }));
    expect(q.toepfe).toBeUndefined();
    expect(q.anteil_wir).toBeUndefined();
    expect(q.gewerke[0]).toMatchObject({ id: 'kueche', budget: 30000 });
    expect(q.gewerke[0].budget_wir).toBeUndefined();
  });
});

describe('Stufen ergeben die Prognose', () => {
  it('auch mit Spartipp auf einen Auftrag und mit offener Gutschrift', () => {
    const gewerke = [G('x', 'Ausbau', 10000)];
    const angebote = [{ gewerk_id: 'x', betrag: 10000, status: 'beauftragt' }];
    const s = simuliere(gewerke, { tipps: [{ gewerk_id: 'x', betrag: 2000 }] });
    const g = rechne({ gewerke: s.gewerke, angebote, einstellungen: E, abzuege: s.abzuege }).gewerke[0];
    const summe = (st) => st.bezahlt + st.beauftragt + st.geplant;
    expect(g.prognose).toBe(8000);
    expect(summe(g.stufen)).toBe(8000);
    const h = rechne({ gewerke, angebote, einstellungen: E, belege: [
      { gewerk_id: 'x', betrag: 5000, bezahlt_am: '2026-11-01' }, { gewerk_id: 'x', betrag: 1000, art: 'Gutschrift' }] }).gewerke[0];
    expect(summe(h.stufen)).toBeCloseTo(h.prognose);
  });
});

describe('Status: optional / später und enthalten in …', () => {
  const gewerke = [
    G('holz', 'Rohbau', 50000),
    G('fassade', 'Rohbau', 20000, { status: 'enthalten', enthalten_in: 'holz' }),
    G('carport', 'Ausstattung', 12000, { status: 'optional' }),
    G('bad', 'Ausbau', 30000),
  ];
  const angebote = [{ gewerk_id: 'carport', status: 'Angebot', betrag: 14000 }];
  it('optional und enthalten zählen nicht; das Budget des Gastgewerks bleibt, wie es ist (keine Doppelzählung)', () => {
    const r = rechne({ gewerke, angebote, belege: [], einstellungen: E });
    const holz = r.gewerke.find((g) => g.id === 'holz');
    expect(holz.budget).toBe(50000);
    expect(holz.prognose).toBe(50000);
    expect(holz.enthaelt).toEqual([{ id: 'fassade', name: 'fassade', budget: 20000 }]);
    expect(r.gesamt.prognose).toBe(80000);
    expect(r.gesamt.gewerkeBudget).toBe(80000);
    expect(r.gesamt.reserve).toBe(20000);
    expect(r.bereiche.find((b) => b.name === 'Rohbau').prognose).toBe(50000);
    expect(r.bereiche.find((b) => b.name === 'Ausstattung')).toBeUndefined();
  });
  it('Angebot enthält die Fassade: gemessen wird nur am Budget des Holzbaus', () => {
    const an = [{ gewerk_id: 'holz', status: 'beauftragt', betrag: 49000 }];
    const r = rechne({ gewerke, angebote: an, belege: [], einstellungen: E });
    const holz = r.gewerke.find((g) => g.id === 'holz');
    expect(holz.prognose).toBe(49000);
    expect(holz.stufen.frei).toBe(1000);
    expect(holz.ampel).toBe('gruen');
  });
  it('eigene Zeile: Summe und Anzahl der optionalen Gewerke (nach Prognose)', () => {
    const r = rechne({ gewerke, angebote, belege: [], einstellungen: E });
    expect(r.gesamt.optional).toEqual({ anzahl: 1, betrag: 14000 });
  });
  it('Gewerke tragen Status, aus-Flag und den Namen des enthaltenden Gewerks', () => {
    const r = rechne({ gewerke, angebote, belege: [], einstellungen: E });
    const by = Object.fromEntries(r.gewerke.map((g) => [g.id, g]));
    expect(by.holz).toMatchObject({ status: 'eingeplant', aus: false });
    expect(by.carport).toMatchObject({ status: 'optional', aus: true });
    expect(by.fassade).toMatchObject({ status: 'enthalten', aus: true, enthaltenIn: 'holz', enthaltenInName: 'holz' });
  });
  it('ohne Status gilt eingeplant', () => {
    const r = rechne({ gewerke: [G('a', 'Ausbau', 100)], angebote: [], belege: [], einstellungen: E });
    expect(r.gewerke[0]).toMatchObject({ status: 'eingeplant', aus: false });
    expect(r.gesamt.optional).toEqual({ anzahl: 0, betrag: 0 });
  });
  it('Hinweise: keine Budget-Hinweise für ausgeklammerte Gewerke, aber Warnung bei Belegen', () => {
    const belege = [{ id: 'b1', gewerk_id: 'carport', betrag: 500, bezahlt_am: '2026-12-01', geprueft: true }];
    const r = rechne({ gewerke, angebote, belege, einstellungen: E });
    const h = hinweise(r, { angebote, belege }, '2026-12-06');
    expect(h.filter((x) => x.gewerk_id === 'fassade')).toEqual([]);
    expect(h.filter((x) => x.gewerk_id === 'carport').map((x) => x.art)).toEqual(['aus-belege']);
    expect(h.find((x) => x.art === 'aus-belege').text).toMatch(/Carport|carport/);
  });
  it('Spartipps bekommen nur eingeplante Gewerke', () => {
    const r = rechne({ gewerke, angebote, belege: [], einstellungen: E });
    expect(spartippsAnfrage(r).gewerke.map((g) => g.id)).toEqual(['holz', 'bad']);
  });
});
