import { describe, it, expect } from 'vitest';
import { heute, istTag, montag, plus, tagName, woche, wochenName } from '../../rezepte/js/lib/woche.js';
import { uhr, zeiten, zutatenImSchritt } from '../../rezepte/js/lib/kochen.js';
import { neuerStore } from '../../rezepte/js/data/store.js';
import { demoApi } from '../../rezepte/js/data/demo.js';

describe('Woche', () => {
  it('rechnet über Jahreswechsel und Zeitumstellung', () => {
    expect(montag('2027-01-01')).toBe('2026-12-28');
    expect(montag('2026-12-28')).toBe('2026-12-28');
    expect(montag('2027-01-03')).toBe('2026-12-28');
    expect(woche('2027-03-22').at(-1)).toBe('2027-03-28');
    expect(plus('2027-03-28', 1)).toBe('2027-03-29');
    expect(heute(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
    expect([istTag('2026-12-31'), istTag('2026-13-45'), istTag('x'), istTag()]).toEqual([true, false, false, false]);
  });
  it('Namen', () => {
    expect([tagName('2026-12-30', '2026-12-30'), tagName('2026-12-31', '2026-12-30'), tagName('2027-01-01', '2026-12-30')]).toEqual(['Heute', 'Morgen', 'Freitag']);
    expect([wochenName('2026-12-28', '2026-12-30'), wochenName('2027-01-04', '2026-12-30'), wochenName('2027-01-11', '2026-12-30')]).toEqual(['Diese Woche', 'Nächste Woche', '11.1. bis 17.1.']);
  });
  it('Store: einplanen, Portionen mit Rückfall, gelöschtes Rezept verschwindet', async () => {
    const api = demoApi(); const s = neuerStore(api, null); await s.laden();
    const p = await s.einplanen('2027-02-01', 'demo-2', 2);
    s.planPortionen(p.id, 3); await s.planPortionen(p.id, 4);
    expect(s.plan('2027-02-01')).toMatchObject([{ portionen: 4, rezept: { id: 'demo-2' } }]);
    api.aendere = async () => { throw Object.assign(new Error('abgelehnt'), { code: '23514' }); };
    s.planPortionen(p.id, 5); expect(s.plan('2027-02-01')[0].portionen).toBe(5);
    await new Promise((r) => setTimeout(r, 5));
    expect(s.plan('2027-02-01')[0].portionen).toBe(4);
    await s.papierkorb('demo-2', true);
    expect(s.plan('2027-02-01')).toEqual([]);
  });
});

describe('Kochmodus', () => {
  it('Zeiten im Text', () => {
    expect(zeiten('Darin 8 – 10 Min. anrösten, dann 1,5 Stunden ruhen, nochmal 8 Minuten.').map((z) => z.minuten)).toEqual([8, 90, 8]);
    expect(zeiten('In 2 cm große Stücke, bei 200 °C, 3 Minzblätter')).toEqual([]);
    expect(zeiten('10 bis 12 Minuten')[0]).toEqual({ minuten: 10, text: '10–12 Min.' });
    expect([uhr(480000), uhr(61000), uhr(3661000), uhr(-5)]).toEqual(['8:00', '1:01', '1:01:01', '0:00']);
  });
  it('Zutaten im Schritt', () => {
    const z = (name, vorrat = false, mengen = { 2: 1 }) => ({ name, vorrat, mengen });
    const alle = [z('rote Spitzpaprika'), z('Knoblauchzehe'), z('Kirschtomaten'), z('Kochsahne'), z('Gemüsebrühe'), z('Gewürzmischung „Hello Smoky Paprika“'), z('Basmatireis'), z('Tomatenpesto'), z('Champignons'), z('Karotte'), z('Öl', true), z('Salz', true, {})];
    const f = (t) => zutatenImSchritt(alle, t).map((x) => x.name);
    expect(f('Paprikahälften und Knoblauch in Öl anbraten, salzen, Salz')).toEqual(['rote Spitzpaprika', 'Knoblauchzehe', 'Öl']);
    expect(f('Tomatenhälften, Sahne und Gemüsebrühpulver einrühren')).toEqual(['Kirschtomaten', 'Kochsahne', 'Gemüsebrühe']);
    expect(f('Gewürzmischung „Hello Smokey Paprika“ mit Karotten mischen')).toEqual(['Gewürzmischung „Hello Smoky Paprika“', 'Karotte']);
    expect(f('Tomatenpesto unter den Reis rühren, Champignons dazu')).toEqual(['Basmatireis', 'Tomatenpesto', 'Champignons']);
    expect(f('Paprika anrösten')).toEqual(['rote Spitzpaprika']);
    expect(f('Das Gemüse kreisförmig anrichten')).toEqual([]);
  });
});
