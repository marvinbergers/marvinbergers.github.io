import { describe, it, expect, vi } from 'vitest';
import { namensform, neuerImport, ohneDoppelte, paare } from '../../rezepte/js/lib/karten.js';
import { GLEICH, uebereinstimmung } from '../../rezepte/js/lib/bildvergleich.js';
import { alsText, ausText, schrittText } from '../../rezepte/js/lib/zutaten.js';
import { KarteUnlesbar } from '../../rezepte/js/data/remote.js';
import { neuerStore } from '../../rezepte/js/data/store.js';
import { demoApi } from '../../rezepte/js/data/demo.js';

const d = (name, inhalt = name) => new File([inhalt], name, { type: 'image/jpeg' });

describe('Fotos ordnen', () => {
  it('-1 und -2 gehören zusammen, egal in welcher Reihenfolge; Rest zu zweit', () => {
    const p = paare([d('Su_ppe mit Brot-2.jpeg'), d('IMG_0011.jpg'), d('Su_ppe mit Brot-1.jpeg'), d('IMG_0012.jpg'), d('IMG_0013.jpg')]);
    expect(p.map((x) => [x.name, x.fotos.map((f) => f.name), x.sicher])).toEqual([
      ['Suppe mit Brot', ['Su_ppe mit Brot-1.jpeg', 'Su_ppe mit Brot-2.jpeg'], true],
      ['', ['IMG_0011.jpg', 'IMG_0012.jpg'], false], ['', ['IMG_0013.jpg'], false]]);
  });
  it('gleiche Dateien nur einmal; Namen mit und ohne Umlaut gleich', async () => {
    const x = [d('a-1.jpg', 'x'), d('b.jpg', 'x'), d('c.jpg', 'y'), d('lang.jpg', 'lang')];
    expect((await ohneDoppelte(x, (f) => f.text())).map((f) => f.name)).toEqual(['a-1.jpg', 'c.jpg', 'lang.jpg']);
    expect(namensform('Cremige Ja_gerpfanne')).toBe(namensform('Cremige Jägerpfanne'));
  });
});

describe('Mengen und Schritte der Karte', () => {
  const z = [{ name: 'Schalotte', einheit: '', vorrat: false, mengen: { 2: 1, 3: 1.5, 4: 2 } }, { name: 'Reis', einheit: 'g', vorrat: false, mengen: { 2: 150, 3: 225, 4: 300 } }];
  it('drei Werte im Formular, einzeln änderbar', () => {
    const t = alsText(z, 2, false);
    expect(t).toBe('1 | 1½ | 2 Schalotte\n150 | 225 | 300 g Reis');
    expect(ausText(t, 2, false, z)).toEqual(z);
    expect(ausText(t.replace('300', '320'), 2, false, z)[1].mengen).toEqual({ 2: 150, 3: 225, 4: 320 });
  });
  it('Text zeigt nur den Wert der gewählten Portionen', () => {
    const t = 'Mit 300 ml [450 ml | 600 ml] Wasser und ½ TL [¾ TL | 1 TL] Salz aufkochen.';
    expect([2, 3, 4].map((p) => schrittText(t, p))).toEqual(['Mit 300 ml Wasser und ½ TL Salz aufkochen.', 'Mit 450 ml Wasser und ¾ TL Salz aufkochen.', 'Mit 600 ml Wasser und 1 TL Salz aufkochen.']);
    expect(schrittText(t, 6)).toBe(t);
    expect(schrittText('Ohne [Klammer].', 3)).toBe('Ohne [Klammer].');
  });
});

describe('Bildvergleich', () => {
  const bild = (b, h, f) => { const rgba = new Uint8ClampedArray(b * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) rgba.set([...f(x / b, y / h), 255], (y * b + x) * 4); return { b, h, rgba }; };
  const motiv = (x, y) => (Math.hypot(x - 0.4, y - 0.5) < 0.25 ? [220, 90 + 100 * x, 40] : x > 0.75 ? [30, 60, 160] : [120, 200 * y, 90]);
  it('erkennt den Ausschnitt wieder, ein anderes Bild nicht', () => {
    const web = bild(120, 80, motiv);
    expect(uebereinstimmung(bild(96, 72, (x, y) => motiv(0.05 + x * 0.8, 0.05 + y * 0.9)), web)).toBeGreaterThan(0.9);
    expect(uebereinstimmung(bild(96, 72, (x, y) => (y > 0.6 ? [230, 230, 220] : [40, 120 * x, 40])), web)).toBeLessThan(GLEICH);
  });
});

describe('Import', () => {
  const teile = () => ({ karte: async (f) => f, pixel: vi.fn(async (x, b, h) => ({ b, h, rgba: new Uint8ClampedArray(b * h * 4).map((_, i) => ((i * 7) % 251)) })), verkleinere: vi.fn(async (q, box) => ({ gross: q, klein: q, box })) });
  const ergebnis = (x = {}) => ({ felder: { titel: 'Kartensuppe', untertitel: '', portionen: 2, dauer_min: 30, schlagworte: [], zutaten: [], schritte: [] }, vorderseite: 1, foto: [0, 0, 900, 600], hinweise: ['a'], website: null, ...x });
  async function bau(karteLesen) {
    const api = { ...demoApi(), karteLesen, webFoto: vi.fn(async () => new Blob(['web'])) };
    const speichern = vi.spyOn(api, 'speichern'); const store = neuerStore(api, null); await store.laden();
    const t = teile(); return { api, speichern, store, t, imp: neuerImport(store, t) };
  }
  it('legt gelesene Karten unter „Zu prüfen“ ab, vertauschte Seiten richtig herum', async () => {
    const { store, imp, speichern } = await bau(async () => ergebnis({ vorderseite: 2, website: { link: 'https://www.hellofresh.de/recipes/x', abweichungen: ['b'], bilder: [] } }));
    await imp.waehle([d('Kartensuppe-1.jpg'), d('Kartensuppe-2.jpg')]);
    await imp.starte();
    expect(store.aktive()).toHaveLength(6);
    expect(store.zuPruefen()[0]).toMatchObject({ titel: 'Kartensuppe', quelle: 'hellofresh', status: 'pruefen', hinweise: ['a', 'b'], quell_link: 'https://www.hellofresh.de/recipes/x' });
    expect(speichern.mock.calls[0][4].karte_vorn.name).toBe('Kartensuppe-2.jpg');
    // Noch einmal gewählt: wird als vorhanden erkannt und nicht erneut gelesen.
    await imp.waehle([d('Kartensuppe-1.jpg'), d('Kartensuppe-2.jpg')]); await imp.starte();
    expect(imp.karten[0].stand).toBe('vorhanden'); expect(store.zuPruefen()).toHaveLength(1);
  });
  it('Website-Foto nur bei gleichem Bild, sonst Ausschnitt der Karte', async () => {
    const x = await bau(async () => ergebnis({ website: { link: null, abweichungen: [], bilder: ['https://img/w_1600/a.jpg'] } }));
    await x.imp.waehle([d('K-1.jpg'), d('K-2.jpg')]); await x.imp.starte();
    expect(x.api.webFoto).toHaveBeenCalledTimes(1); // nur die kleine Fassung zum Vergleichen
    expect(x.speichern.mock.calls[0][3].box).toEqual([0, 0, 900, 600]);
    const y = await bau(async () => ergebnis({ website: { link: null, abweichungen: [], bilder: ['https://img/w_1600/a.jpg'] } }));
    y.t.pixel.mockImplementation(async (q, b, h) => { const rgba = new Uint8ClampedArray(b * h * 4); for (let i = 0; i < b * h; i++) rgba.fill((i % b) / b > 0.5 ? 200 : 20, i * 4, i * 4 + 3); return { b, h, rgba }; });
    await y.imp.waehle([d('K-1.jpg'), d('K-2.jpg')]); await y.imp.starte();
    expect(y.api.webFoto).toHaveBeenLastCalledWith('https://img/w_1600/a.jpg', 1600);
  });
  it('unlesbar: Fotos bleiben erhalten; Netzfehler: noch einmal möglich, andere Karten laufen weiter', async () => {
    let n = 0;
    const { store, imp, speichern } = await bau(async (f) => { if (f[0].name === 'A-1.jpg') throw new KarteUnlesbar(); if (f[0].name === 'B-1.jpg' && !n++) throw new Error('Netz'); return ergebnis({ felder: { ...ergebnis().felder, titel: f[0].name } }); });
    await imp.waehle(['A-1', 'A-2', 'B-1', 'B-2', 'C-1', 'C-2'].map((x) => d(`${x}.jpg`))); await imp.starte();
    expect(imp.karten.map((k) => k.stand)).toEqual(['fertig', 'fehler', 'fertig']);
    expect(speichern.mock.calls.find((c) => c[1].titel === 'A')[4].karte_hinten.name).toBe('A-2.jpg');
    await imp.nochmal(imp.karten[1]);
    expect(store.zuPruefen()).toHaveLength(3);
  });
});
