import { describe, it, expect } from 'vitest';
import { rechne, umlage, anteilWir, belegBetrag, hinweise, abfluss, simuliere, budgetAenderungen, einstellungen } from '../../bautagebuch/js/lib/kosten.js';

const E = [
  ['budget_gesamt', 100000], ['topf_wir', 50000], ['topf_eltern', 40000], ['topf_erwerb', 5000],
  ['flaeche_wir', 60], ['flaeche_eltern', 40], ['name_wir', 'A'], ['name_eltern', 'B'],
].map(([schluessel, wert]) => ({ schluessel, wert }));
const G = (id, bereich, w = 0, e = 0, gem = 0, extra = {}) => ({ id, name: id, bereich, budget_wir: w, budget_eltern: e, budget_gemeinsam: gem, ...extra });

describe('Grundlagen', () => {
  it('Umlage nach Fläche', () => {
    const a = anteilWir(einstellungen(E));
    expect(a).toBeCloseTo(0.6);
    expect(umlage(1000, 'gemeinsam', a)).toEqual({ wir: 600, eltern: 400 });
    expect(umlage(1000, 'wir', a)).toEqual({ wir: 1000, eltern: 0 });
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
    const g = [G('holz', 'Rohbau', 0, 0, 40000)];
    let r = rechne({ gewerke: g, einstellungen: E });
    expect(r.gewerke[0].prognose).toBeCloseTo(40000);
    r = rechne({ gewerke: g, einstellungen: E, angebote: [
      { gewerk_id: 'holz', partei: 'gemeinsam', betrag: 75000, status: 'Angebot' },
      { gewerk_id: 'holz', partei: 'gemeinsam', betrag: 60000, status: 'Vergleichsangebot' }] });
    expect(r.gewerke[0].prognose).toBeCloseTo(75000);
    expect(r.gewerke[0].ampel).toBe('rot');
    r = rechne({ gewerke: g, einstellungen: E, angebote: [
      { gewerk_id: 'holz', partei: 'gemeinsam', betrag: 75000, status: 'Angebot' },
      { gewerk_id: 'holz', partei: 'gemeinsam', betrag: 38000, status: 'beauftragt' },
      { gewerk_id: 'holz', partei: 'gemeinsam', betrag: 1000, status: 'Nachtrag offen' }],
      belege: [{ gewerk_id: 'holz', partei: 'gemeinsam', betrag: 10000, bezahlt_am: '2026-11-01', geprueft: true }] });
    const h = r.gewerke[0];
    expect(h.prognose).toBeCloseTo(39000);
    expect(h.stufen.bezahlt).toBeCloseTo(10000);
    expect(h.stufen.beauftragt).toBeCloseTo(28000);
    expect(h.stufen.geplant).toBeCloseTo(1000);
    expect(h.stufen.frei).toBeCloseTo(1000);
    expect(h.ampel).toBe('gruen');
    r = rechne({ gewerke: g, einstellungen: E, belege: [{ gewerk_id: 'holz', partei: 'wir', betrag: 50000 }] });
    expect(r.gewerke[0].prognose).toBeCloseTo(50000 + 40000 * 0.4); // Ist wir übersteigt Budgetanteil wir
  });
});

describe('Töpfe, Bereiche, Gesamt', () => {
  const gewerke = [G('kueche', 'Ausstattung', 30000), G('bad', 'Ausbau', 0, 28000), G('wp', 'Technik', 0, 0, 40000), G('notar', 'Erwerb', 0, 0, 5700)];
  it('Topf je Seite inkl. Anteil gemeinsam, Erwerb getrennt, Reserve als Rest', () => {
    const r = rechne({ gewerke, einstellungen: E });
    const t = Object.fromEntries(r.toepfe.map((x) => [x.key, x]));
    expect(t.wir.prognose).toBeCloseTo(30000 + 24000);
    expect(t.wir.stufen.frei).toBeCloseTo(50000 - 54000);
    expect(t.wir.name).toBe('A');
    expect(t.eltern.prognose).toBeCloseTo(28000 + 16000);
    expect(t.erwerb.prognose).toBeCloseTo(5700);
    expect(t.reserve.budget).toBe(5000);
    expect(r.gesamt.prognose).toBeCloseTo(103700);
    expect(r.gesamt.frei).toBeCloseTo(-3700);
    expect(r.bereiche.map((b) => b.name)).toEqual(['Ausbau', 'Technik', 'Ausstattung', 'Erwerb']);
  });
  it('Verpflichtung und Steuer', () => {
    const belege = [
      { gewerk_id: 'bad', partei: 'eltern', betrag: 1000, bezahlt_am: '2026-11-01', bezahlt_von: 'wir', lohnanteil: 300 },
      { gewerk_id: 'wp', partei: 'gemeinsam', betrag: 2500, bezahlt_am: '2026-11-01', bezahlt_von: 'eltern', foerderfaehig: true },
      { gewerk_id: 'notar', partei: 'eltern', betrag: 900, bezahlt_am: '2026-11-01', bezahlt_von: 'wir' }, // Erwerb zählt nicht zur Ausbauverpflichtung
    ];
    const r = rechne({ gewerke, belege, einstellungen: [...E, { schluessel: 'verpflichtung_eltern', wert: 10000 }] });
    expect(r.verpflichtung.vonUns).toBe(1000);
    expect(r.verpflichtung.selbst).toBe(2500);
    expect(r.verpflichtung.erfuellt).toBeCloseTo(0.1);
    expect(r.steuer).toEqual({ lohn: 300, lohnBestand: 0, foerder: 2500 });
  });
});

describe('Hinweise', () => {
  it('über Budget, Vergleichsangebot, Skonto, fällig, beweglich, Material, ungeprüft', () => {
    const gewerke = [G('holz', 'Rohbau', 10000), G('kueche', 'Ausstattung', 30000), G('maler', 'Ausbau', 0, 0, 0, { eigenleistung: true })];
    const angebote = [{ gewerk_id: 'holz', partei: 'wir', betrag: 20000, status: 'Angebot', geprueft: true }];
    const belege = [
      { id: 'b1', firma: 'X', betrag: 1000, betrag_skonto: 970, skonto_bis: '2026-12-05', faellig_am: '2026-12-20', gewerk_id: 'holz', partei: 'wir' },
      { id: 'b2', firma: 'Y', betrag: 500, faellig_am: '2026-11-20', gewerk_id: 'holz', partei: 'wir', geprueft: true },
    ];
    const r = rechne({ gewerke, angebote, belege, einstellungen: E });
    const h = hinweise(r, { angebote, belege }, '2026-12-01');
    const arten = h.map((x) => x.art);
    expect(arten).toEqual(expect.arrayContaining(['ueber', 'vergleich', 'skonto', 'faellig', 'beweglich', 'material', 'ungeprueft']));
    expect(h[0].art).toBe('faellig'); // überfällig zuerst
    expect(h.find((x) => x.art === 'skonto').text).toContain('30 €');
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
    const s = simuliere(gewerke, { verschiebungen: [{ von: { gewerk_id: 'kueche', partei: 'wir' }, nach: { gewerk_id: 'holz', partei: 'wir' }, betrag: 5000 }] });
    expect(s.gewerke.find((g) => g.id === 'kueche').budget_wir).toBe(25000);
    expect(s.gewerke.find((g) => g.id === 'holz').budget_wir).toBe(15000);
    expect(gewerke[0].budget_wir).toBe(30000);
    expect(budgetAenderungen(gewerke, s.gewerke)).toEqual([
      { id: 'kueche', patch: { budget_wir: 25000 } }, { id: 'holz', patch: { budget_wir: 15000 } }]);
  });
  it('Tipp senkt Budget; bei Angebot auch die Prognose – ohne Doppelabzug', () => {
    const angebote = [{ gewerk_id: 'holz', partei: 'wir', betrag: 20000, status: 'Angebot' }];
    const s = simuliere(gewerke, { tipps: [{ gewerk_id: 'holz', partei: 'wir', betrag: 3000 }, { gewerk_id: 'kueche', partei: 'wir', betrag: 4000 }] });
    const r = rechne({ gewerke: s.gewerke, angebote, einstellungen: E, abzuege: s.abzuege });
    expect(r.gewerke.find((g) => g.id === 'holz').prognose).toBe(17000);
    expect(r.gewerke.find((g) => g.id === 'kueche').prognose).toBe(26000);
  });
});

describe('Stufen ergeben die Prognose', () => {
  it('auch mit Spartipp auf einen Auftrag und mit offener Gutschrift', () => {
    const gewerke = [G('x', 'Ausbau', 10000)];
    const angebote = [{ gewerk_id: 'x', partei: 'wir', betrag: 10000, status: 'beauftragt' }];
    const s = simuliere(gewerke, { tipps: [{ gewerk_id: 'x', partei: 'wir', betrag: 2000 }] });
    const g = rechne({ gewerke: s.gewerke, angebote, einstellungen: E, abzuege: s.abzuege }).gewerke[0];
    const summe = (st) => st.bezahlt + st.beauftragt + st.geplant;
    expect(g.prognose).toBe(8000);
    expect(summe(g.stufen)).toBe(8000);
    const h = rechne({ gewerke, angebote, einstellungen: E, belege: [
      { gewerk_id: 'x', partei: 'wir', betrag: 5000, bezahlt_am: '2026-11-01' }, { gewerk_id: 'x', partei: 'wir', betrag: 1000, art: 'Gutschrift' }] }).gewerke[0];
    expect(summe(h.stufen)).toBeCloseTo(h.prognose);
  });
});
