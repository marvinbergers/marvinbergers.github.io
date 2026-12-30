import { afterEach, describe, it, expect, vi } from 'vitest';
import { adresse, alsText, hole, internIp } from '../../supabase/functions/link-lesen/holen.ts';
import { ausClaude, ausHelloFresh, ausSchema, fertig, klartext, minutenAus } from '../../supabase/functions/link-lesen/logic.ts';
import { findeAdresse } from '../../rezepte/js/ui/Link.js';

const seite = (daten, mehr = '') => `<html><head><title>Titel &amp; mehr</title><meta content="https://x.example.org/og.jpg" property="og:image">${mehr}
  <script type="application/ld+json">{kaputt</script><script type='application/ld+json'>${typeof daten === 'string' ? daten : JSON.stringify(daten)}</script></head><body><nav>Menü</nav><p>Text</p></body></html>`;
const R = { '@type': ['Recipe', 'NewsArticle'], name: 'M&uuml;slikuchen', recipeYield: ['4', '4 Portionen'], prepTime: 'PT20M', cookTime: 'PT1H', image: [{ '@type': 'ImageObject', url: '/a.jpg' }], keywords: 'Kuchen, Vegetarisch',
  recipeIngredient: ['250 g Mehl', '1&#189; TL Zimt', '<b>2</b> Eier', 'Salz und Pfeffer', '3 EL Olivenöl', ''],
  recipeInstructions: [{ '@type': 'HowToSection', name: 'Teig', itemListElement: [{ '@type': 'HowToStep', text: '1. Mehl <i>sieben</i>.' }] }, 'Backen.\nAbkühlen.'] };

describe('Adressen', () => {
  it('nur öffentliche https-Adressen', () => {
    expect(adresse('http://www.example.org/a?b=1').href).toBe('https://www.example.org/a?b=1');
    expect(adresse('/bild.jpg', 'https://example.org/x/').href).toBe('https://example.org/bild.jpg');
    for (const x of ['ftp://example.org', 'https://localhost/', 'https://127.0.0.1/', 'https://2130706433/', 'https://0x7f.1/', 'https://[::1]/', 'https://169.254.169.254/latest', 'https://example.org:8080/', 'https://a:b@example.org/',
      'https://db.internal/', 'https://router.local', 'https://abc.supabase.co/rest', 'javascript:alert(1)', 'data:text/html,x', '', null, `https://example.org/${'a'.repeat(3000)}`]) expect(adresse(x), x).toBeNull();
  });
  it('interne IPs', () => {
    for (const ip of ['10.1.2.3', '127.0.0.1', '172.16.0.1', '192.168.1.1', '169.254.1.1', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:10.0.0.1']) expect(internIp(ip), ip).toBe(true);
    for (const ip of ['93.184.216.34', '172.32.0.1', '2606:2800:220:1::1']) expect(internIp(ip), ip).toBe(false);
  });
  it('Adresse aus geteiltem Text', () => {
    expect(findeAdresse('Lecker! https://www.example.org/r/1?x=2). Oder?')).toBe('https://www.example.org/r/1?x=2');
    expect(findeAdresse(' www.example.org/r ')).toBe('https://www.example.org/r');
    expect(findeAdresse('Nudeln mit Soße')).toBeNull();
  });
});

describe('Abruf', () => {
  afterEach(() => vi.unstubAllGlobals());
  const los = (max = 1000) => hole(new URL('https://example.org/'), max, '*/*', AbortSignal.timeout(1000));
  it('Weiterleitung nur auf erlaubte Ziele, Größe begrenzt', async () => {
    const weiter = (l) => new Response(null, { status: 302, headers: { location: l } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(weiter('/neu')).mockResolvedValueOnce(new Response('ok', { headers: { 'content-type': 'text/html' } })));
    expect((await los()).url.href).toBe('https://example.org/neu');
    vi.stubGlobal('fetch', vi.fn(async () => weiter('https://127.0.0.1/')));
    await expect(los()).rejects.toThrow('Weiterleitung');
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.stubGlobal('fetch', vi.fn(async () => weiter('/')));
    await expect(los()).rejects.toThrow();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('x'.repeat(2000))));
    await expect(los()).rejects.toThrow('zu groß');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nein', { status: 403 })));
    await expect(los()).rejects.toThrow('403');
  });
  it('Zeichensatz', () => {
    expect(alsText(new Uint8Array([0xfc]), 'text/html; charset=iso-8859-1')).toBe('ü');
    expect(alsText(new TextEncoder().encode('ü'), 'text/html')).toBe('ü');
  });
});

describe('Rezeptdaten', () => {
  it('schema.org, auch verschachtelt und mit HTML', () => {
    const r = fertig(ausSchema(seite({ '@graph': [{ '@type': 'WebPage' }, R] })));
    expect(r.felder).toMatchObject({ titel: 'Müslikuchen', portionen: 4, dauer_min: 80, schlagworte: ['vegetarisch'], schritte: [{ text: 'Mehl sieben.' }, { text: 'Backen.' }, { text: 'Abkühlen.' }] });
    expect(r.felder.zutaten).toEqual([
      { name: 'Mehl', einheit: 'g', vorrat: false, mengen: { 4: 250 } }, { name: 'Zimt', einheit: 'TL', vorrat: false, mengen: { 4: 1.5 } }, { name: 'Eier', einheit: '', vorrat: false, mengen: { 4: 2 } },
      { name: 'Salz und Pfeffer', einheit: '', vorrat: true, mengen: {} }, { name: 'Olivenöl', einheit: 'EL', vorrat: true, mengen: { 4: 3 } }]);
    expect(r.bilder).toEqual(['/a.jpg', 'https://x.example.org/og.jpg']);
    expect(r.hinweise).toEqual([]);
  });
  it('Zeilenumbrüche im JSON, fehlende Angaben, große Ausbeute', () => {
    const r = fertig(ausSchema(seite('{"@type":"Recipe","name":"A\nB","recipeYield":"24 Stück","recipeIngredient":["1 Ei"]}')));
    expect(r.felder).toMatchObject({ titel: 'A B', portionen: 2, dauer_min: null });
    expect(r.hinweise).toEqual(['Auf der Seite steht „24 Stück“. Bitte die Portionen prüfen.', 'Es wurden keine Kochschritte gefunden.']);
    expect(ausSchema(seite({ '@type': 'Article' }))).toBeNull();
    expect([minutenAus('P0DT1H30M'), minutenAus('PT45M'), minutenAus('PT0M'), minutenAus('30 Min')]).toEqual([90, 45, null, null]);
  });
  it('HelloFresh: Mengen für 2, 3 und 4 Personen, Vorrat', () => {
    const recipe = { name: 'Reistopf', headline: 'mit Dip', imagePath: '/image/x.jpg', ingredients: [{ id: 'a', name: 'Reis', shipped: true }, { id: 'b', name: 'Ei', shipped: true }, { id: 'c', name: 'Salz', shipped: false }, { id: 'd', name: 'Öl', shipped: false }],
      yields: [2, 3, 4].map((n) => ({ yields: n, ingredients: [{ id: 'a', amount: n * 75, unit: 'g' }, { id: 'b', amount: n, unit: 'Stück' }, { id: 'c', amount: null, unit: 'nach Geschmack' }, { id: 'd', amount: n / 2, unit: 'Esslöffel' }] })) };
    const h = seite({ ...R, recipeInstructions: [{ text: '100 ml [150 ml | 200 ml] Wasser\\* zugeben.' }] }, `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps: { ssrPayload: { recipe } } } })}</script>`);
    const r = ausHelloFresh(h);
    expect(r.felder).toMatchObject({ titel: 'Reistopf', untertitel: 'mit Dip', portionen: 2, schritte: [{ text: '100 ml [150 ml | 200 ml] Wasser zugeben.' }] });
    expect(r.felder.zutaten).toEqual([{ name: 'Reis', einheit: 'g', vorrat: false, mengen: { 2: 150, 3: 225, 4: 300 } }, { name: 'Ei', einheit: '', vorrat: false, mengen: { 2: 2, 3: 3, 4: 4 } }, { name: 'Salz', einheit: '', vorrat: true, mengen: {} },
      { name: 'Öl', einheit: 'EL', vorrat: true, mengen: { 2: 1, 3: 1.5, 4: 2 } }]);
    expect(r.bilder[0]).toMatch(/^https:\/\/img\.hellofresh\.com\/.*\/image\/x\.jpg$/);
    expect(ausHelloFresh(seite(R))).toBeNull();
  });
  it('Text für Claude und seine Antwort', () => {
    expect(klartext(seite(R, '<style>x{}</style>'))).toBe('Titel & mehr\nText');
    expect(ausClaude({ rezept: false }, [])).toBeNull();
    const r = fertig(ausClaude({ rezept: true, titel: 'Suppe', untertitel: '', portionen: '', minuten: 25, zutaten: ['1 l Brühe'], schritte: ['Kochen.'], schlagworte: ['Suppe', 'Quatsch'], unsicher: ['Salz fehlt'] }, ['https://a.example/b.jpg']));
    expect(r.felder).toMatchObject({ dauer_min: 25, schlagworte: ['Suppe'], zutaten: [{ name: 'Brühe', einheit: 'l' }] });
    expect(r.hinweise).toEqual(['Die Portionszahl war nicht angegeben, bitte prüfen.', 'Salz fehlt']);
  });
});
