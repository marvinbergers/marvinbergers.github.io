import { describe, it, expect } from 'vitest';
import { bereinige, inhalt, uebersetze, MAX_DATEN } from '../../supabase/functions/karte-lesen/logic.ts';
import { kandidaten, leseSeite, vergleiche } from '../../supabase/functions/karte-lesen/website.ts';

const roh = (x = {}) => ({ vorderseite: 1, zusammen: true, titel: 'Bunte Reispfanne', untertitel: 'mit Dip', minuten_von: 25, minuten_bis: 35, kcal: 700,
  zutaten: [{ name: 'Reis', einheit: 'g', vorrat: false, p2: 150, p3: 225, p4: 300 }, { name: 'Zwiebel', einheit: 'Stück', vorrat: false, p2: 1, p3: 1, p4: 2 },
    { name: 'Paprika', einheit: '', vorrat: false, p2: 1, p3: 2, p4: 2 }, { name: 'Salz', einheit: '', vorrat: true, p2: null, p3: null, p4: null }],
  schritte: ['Reis kochen.', 'Alles braten.'], schlagworte: ['Reis', 'Quatsch'], foto: { x1: 0, y1: 300, x2: 1600, y2: 1500 }, unsicher: [], ...x });

describe('karte-lesen', () => {
  it('prüft die Anfrage', () => {
    expect(bereinige({ bilder: ['QUJD', 'QUJD'] }).ok).toBe(true);
    for (const bilder of [undefined, [], ['a', 'b', 'c'].map(() => 'QUJD'), ['kein base64!'], [''], ['A'.repeat(MAX_DATEN + 1)]]) expect(bereinige({ bilder }).ok).toBe(false);
    expect(inhalt(['QUJD', 'QUJD']).filter((x) => x.type === 'image')).toHaveLength(2);
  });
  it('bringt die Antwort in die Form der App', () => {
    const r = uebersetze(roh());
    expect(r.felder).toMatchObject({ dauer_min: 30, portionen: 2, schlagworte: ['Reis'], schritte: [{ text: 'Reis kochen.' }, { text: 'Alles braten.' }] });
    expect(r.felder.zutaten[1]).toEqual({ name: 'Zwiebel', einheit: '', vorrat: false, mengen: { 2: 1, 3: 1, 4: 2 } });
    expect(r.felder.zutaten[3].mengen).toEqual({});
    expect(r).toMatchObject({ foto: [0, 300, 1600, 1500], hinweise: [], vorderseite: 1 });
  });
  it('meldet Auffälliges', () => {
    const z = roh().zutaten; z[0].p3 = 22; z[2].p4 = null;
    const h = uebersetze(roh({ zutaten: z, schritte: [], zusammen: false, unsicher: ['Dip schwer lesbar'] })).hinweise.join('\n');
    for (const t of ['nicht zusammen', 'keine Kochschritte', 'Reis: Mengen', 'Paprika: Menge fehlt für 4', 'Dip schwer']) expect(h).toContain(t);
    expect(uebersetze({}).hinweise.length).toBeGreaterThan(2);
  });
});

describe('Rezeptseite finden', () => {
  const id = '0123456789abcdef01234567';
  const adresse = (s) => `https://www.hellofresh.de/recipes/${s}-${id}`;
  it('ähnliche Namen zuerst, Thermomix hinten', () => {
    const l = [adresse('nudelsalat-mit-ei'), adresse('bunte-reispfanne-thermomix'), adresse('bunte-reispfanne-mit-sosze'), adresse('bunte-reispfanne')];
    expect(kandidaten('Bunte Reispfanne', l)[0]).toBe(l[3]);
    expect(kandidaten('Bunte Reispfanne', l)).not.toContain(l[0]);
  });
  const html = (menge4 = 300) => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { ssrPayload: { recipe: {
    websiteUrl: adresse('bunte-reispfanne'), imagePath: '/image/reis-1.jpg', nutrition: [{ unit: 'kJ', amount: 2900 }, { unit: 'kcal', amount: 700 }],
    ingredients: [{ id: 'r', name: 'Reis' }, { id: 'z', name: 'rote Zwiebel' }, { id: 'p', name: 'Paprika' }],
    yields: [[2, 150, 1, 1], [3, 225, 1, 2], [4, menge4, 2, 2]].map(([y, r, z, p]) => ({ yields: y, ingredients: [{ id: 'r', amount: r }, { id: 'z', amount: z }, { id: 'p', amount: p }] })) } } } } })}</script>`;
  it('liest die Seite, bestätigt dieselbe Fassung und nennt Abweichungen', () => {
    const s = leseSeite(html(320));
    expect(s).toMatchObject({ kcal: 700, bild: 'https://img.hellofresh.com/f_jpg,fl_lossy,q_auto,w_1600/hellofresh_s3/image/reis-1.jpg' });
    const v = vergleiche(uebersetze(roh()).felder.zutaten, 700, s);
    expect(v.passt).toBe(true); expect(v.abweichungen).toEqual(['Reis für 4: Karte 300, HelloFresh-Website 320 g.']);
    expect(vergleiche([{ name: 'Nudeln' }, { name: 'Ei' }, { name: 'Käse' }].map((x) => ({ ...x, einheit: '', vorrat: false, mengen: {} })), 1, s).passt).toBe(false);
    expect(leseSeite('<html></html>')).toBeNull();
  });
});
