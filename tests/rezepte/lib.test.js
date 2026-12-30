import { describe, it, expect } from 'vitest';
import { leseZeile, menge, zeigeMenge, ausText, alsText, schritteAusText, zeile } from '../../rezepte/js/lib/zutaten.js';
import { filtere, schlagworte, schlagworteAusText, dauerText } from '../../rezepte/js/lib/suche.js';

describe('Zutatenzeile lesen', () => {
  it.each([
    ['250 g Spaghetti', 250, 'g', 'Spaghetti'], ['400g Tomaten', 400, 'g', 'Tomaten'], ['1,5 EL Öl', 1.5, 'EL', 'Öl'],
    ['½ Bund Basilikum', 0.5, 'Bund', 'Basilikum'], ['1 ½ TL Salz', 1.5, 'TL', 'Salz'], ['1 1/2 TL Salz', 1.5, 'TL', 'Salz'], ['1½ Zitronen', 1.5, '', 'Zitronen'],
    ['2 Dosen Mais', 2, 'Dose', 'Mais'], ['2-3 Zehen Knoblauch', [2, 3], 'Zehe', 'Knoblauch'], ['1.000 g Mehl', 1000, 'g', 'Mehl'], ['1.5 kg Mehl', 1.5, 'kg', 'Mehl'],
    ['1 Zwiebel', 1, '', 'Zwiebel'], ['- 2 Eier', 2, '', 'Eier'], ['1 Dose (400 g) Tomaten', 1, 'Dose', '(400 g) Tomaten'], ['2 große Eier', 2, '', 'große Eier'],
    ['Salz und Pfeffer', null, '', 'Salz und Pfeffer'], ['3,5% Milch', null, '', '3,5% Milch'], ['1/0 Ei', null, '', '1/0 Ei'], ['12', null, '', '12'],
  ])('%s', (t, m, einheit, name) => { expect(leseZeile(t)).toEqual({ name, einheit, menge: m }); });
  it('leer → null', () => { expect(leseZeile('  ')).toBe(null); });
});

describe('Mengen', () => {
  const z = (mengen, einheit = '') => ({ name: 'x', einheit, mengen });
  it('gedruckter Wert hat Vorrang, sonst vom nächsten umgerechnet', () => {
    expect(menge(z({ 2: 200, 3: 250, 4: 400 }), 3)).toBe(250);
    expect(menge(z({ 2: 200, 4: 500 }), 5)).toBe(625);
    expect(menge(z({}), 4)).toBe(null);
    expect(menge(z({ 2: [2, 3] }), 4)).toEqual([4, 6]);
  });
  it('zeigt küchentauglich an', () => {
    expect(zeigeMenge(z({ 2: 1 }, 'EL'), 3)).toBe('1½ EL');
    expect(zeigeMenge(z({ 4: 1 }), 1)).toBe('¼');
    expect(zeigeMenge(z({ 3: 1 }), 2)).toBe('⅔');
    expect(zeigeMenge(z({ 3: 250 }, 'g'), 2)).toBe('167 g');
    expect(zeigeMenge(z({ 2: 1 }, 'Dose'), 4)).toBe('2 Dosen');
    expect(zeigeMenge(z({ 2: [1, 2] }, 'EL'), 2)).toBe('1–2 EL');
    expect(zeigeMenge(z({ 3: 1 }), 9)).toBe('3');
    expect(zeigeMenge(z({ 10: 1 }), 1)).toBe('0,1');
  });
  it('Formular hin und zurück verliert nichts', () => {
    const alt = [{ name: 'Linsen', einheit: 'g', vorrat: false, mengen: { 2: 166.66, 3: 250 } }, { name: 'Salz', einheit: '', vorrat: true, mengen: {} }];
    expect(ausText(alsText(alt, 2, false), 2, false, alt, 2)).toEqual([alt[0]]);
    expect(ausText('200 g Linsen', 2, false, alt, 2)).toEqual([{ name: 'Linsen', einheit: 'g', vorrat: false, mengen: { 2: 200 } }]);
    // andere Basis: Zahlen gelten für die neue Portionszahl
    expect(ausText('167 g Linsen', 4, false, alt, 2)[0].mengen).toEqual({ 4: 167 });
    for (const t of ['2 Dosen Mais', '1½ EL Öl', '2–3 Zehen Knoblauch', '1 Ei']) expect(zeile(ausText(t, 2, false)[0], 2)).toBe(t);
  });
  it('Schritte ohne Nummerierung', () => { expect(schritteAusText('1. Kochen\n\n2) Essen\n10 Minuten ruhen')).toEqual([{ text: 'Kochen' }, { text: 'Essen' }, { text: '10 Minuten ruhen' }]); });
});

describe('Suche', () => {
  const r = (id, titel, x = {}) => ({ id, titel, untertitel: '', schlagworte: [], zutaten: [], erstellt_am: id, ...x });
  const alle = [r('1', 'Käsespätzle', { dauer_min: 30, schlagworte: ['Pasta'] }), r('2', 'Suppe', { zutaten: [{ name: 'Möhren' }], dauer_min: 40, schlagworte: ['Pasta', 'Suppe'] }), r('3', 'Brot')];
  const ids = (f, fav) => filtere(alle, f, fav).map((x) => x.id);
  it('findet Titel, Zutaten, Umlaute; neueste zuerst', () => {
    expect(ids({})).toEqual(['3', '2', '1']);
    expect(ids({ text: 'moehren SUPPE' })).toEqual(['2']);
    expect(ids({ text: 'KÄSE' })).toEqual(['1']);
  });
  it('filtert', () => {
    expect(ids({ schnell: true })).toEqual(['1']);
    expect(ids({ schlagwort: 'Pasta' })).toEqual(['2', '1']);
    expect(ids({ favorit: true }, new Set(['3']))).toEqual(['3']);
  });
  it('Schlagworte und Dauer', () => {
    expect(schlagworte(alle)).toEqual(['Pasta', 'Suppe']);
    expect(schlagworteAusText('Pasta, schnell,, pasta ')).toEqual(['Pasta', 'schnell']);
    expect([dauerText(null), dauerText(35), dauerText(60), dauerText(95)]).toEqual(['', '35 Min.', '1 Std.', '1 Std. 35 Min.']);
  });
});
