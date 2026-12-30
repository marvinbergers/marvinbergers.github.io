import { describe, it, expect } from 'vitest';
import { bringLink, einkauf, einkaufPortionen, leseWahl, wahlAdresse } from '../../rezepte/js/lib/bring.js';
import { istSchluessel, seite } from '../../supabase/functions/bring-seite/seite.ts';

const z = (name, einheit, mengen, vorrat = false) => ({ name, einheit, mengen, vorrat });
const A = { id: 'a', titel: 'Auflauf', zutaten: [z('Zwiebel', '', { 2: 1, 4: 3 }), z('Sahne', 'l', { 2: 1 }), z('Reis', 'g', { 2: 150, 3: 225, 4: 300 }), z('Dill', '', {}), z('Öl', 'EL', { 2: 1 }, true)] };
const B = { id: 'b', titel: 'Bowl', zutaten: [z('Zwiebeln', '', { 2: 2 }), z('Sahne', 'ml', { 2: 200 }), z('Reis', 'kg', { 2: 1 }), z('Reis', 'EL', { 2: 2 }), z('Dill', '', {}), z('Chili', '', { 2: [1, 2] })] };
const texte = (w) => einkauf(w).map((p) => p.text);

describe('Einkauf', () => {
  it('ein Rezept: gedruckte Mengen der Portionszahl, Schreibweise wie im Rezept', () => {
    expect(texte([{ rezept: A, portionen: 4 }])).toEqual(['3 Zwiebel', '2 l Sahne', '300 g Reis', 'Dill', '2 EL Öl']);
    expect(einkauf([{ rezept: A, portionen: 2 }]).filter((p) => p.vorrat).map((p) => p.text)).toEqual(['1 EL Öl']);
  });
  it('mehrere: gleiche Einheit addiert, g/kg und ml/l umgerechnet, Rest getrennt', () => {
    const p = einkauf([{ rezept: A, portionen: 2 }, { rezept: B, portionen: 2 }]);
    expect(p.map((x) => x.text)).toEqual(['3 Zwiebeln', '1200 ml Sahne', '1150 g Reis', 'Dill', '1 EL Öl', '2 EL Reis', '1–2 Chili']);
    expect(p[0].aus).toEqual(['Auflauf', 'Bowl']);
    expect(new Set(p.map((x) => x.id)).size).toBe(p.length);
  });
  it('Schreibweise für Bring', () => {
    const r = { id: 'c', titel: 'C', zutaten: [z('Schalotte', '', { 2: 1.5 }), z('Gurke', '', { 2: 0.5 }), z('Tomaten', 'Dose', { 2: 2 }), z('Mehl', 'EL', { 2: [1.5, 2] }), z('Dill', 'Bund', { 2: 1 }), z('Salz', '', {})] };
    expect(einkauf([{ rezept: r, portionen: 2 }]).map((p) => p.bring)).toEqual(['1,5 Schalotte', '½ Gurke', 'Tomaten (2 Dosen)', '1,5–2 EL Mehl', '1 Bund Dill', 'Salz']);
  });
  it('Portionen, Adresse und Link', () => {
    const w = [{ rezept: A, portionen: 4 }, { rezept: B, portionen: 2 }];
    expect([einkaufPortionen(w), einkaufPortionen(w.slice(0, 1))]).toEqual([1, 4]);
    expect(leseWahl(wahlAdresse(w).split('/')[2])).toEqual([{ id: 'a', portionen: 4 }, { id: 'b', portionen: 2 }]);
    expect(leseWahl('a:99,b:x,')).toEqual([{ id: 'a', portionen: 20 }, { id: 'b', portionen: 2 }]);
    const u = new URL(bringLink('https://x.example/s?s=1&t=2', 4));
    expect(Object.fromEntries(u.searchParams)).toEqual({ url: 'https://x.example/s?s=1&t=2', source: 'web', baseQuantity: '4', requestedQuantity: '4' });
  });
});

describe('Seite für Bring', () => {
  it('schema.org-Daten, nichts bricht aus dem Skript oder HTML aus', () => {
    const boese = '</script><img src=x onerror=1>';
    const h = seite({ titel: boese, portionen: 2, zutaten: ['250 g Mehl', boese] });
    expect(h.match(/<\/script>/g)).toHaveLength(1);
    expect(h).not.toContain('<img');
    const d = JSON.parse(h.match(/ld\+json">(.*?)<\/script>/)[1]);
    expect(d).toMatchObject({ '@type': 'Recipe', name: boese, recipeYield: '2 Portionen', recipeIngredient: ['250 g Mehl', boese] });
  });
  it('Schlüssel nur als UUID', () => {
    expect(istSchluessel('0b9f2c1e-1111-4222-8333-abcdefabcdef')).toBe(true);
    for (const s of [null, '', 'x', "0b9f2c1e-1111-4222-8333-abcdefabcdef'"]) expect(istSchluessel(s)).toBe(false);
  });
});
