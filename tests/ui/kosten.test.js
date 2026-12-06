// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, click, type, byText } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { demoSeed } from '../../bautagebuch/js/data/demo.js';
import { KostenView } from '../../bautagebuch/js/ui/Kosten.js';
import { zahlLesen } from '../../bautagebuch/js/ui/KostenFormulare.js';

const warte = async () => { for (let i = 0; i < 5; i++) await flush(); };
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = ''; location.hash = '#/kosten'; });

async function zeige(api, hash = '#/kosten') {
  location.hash = hash;
  const el = mount(html`<${ApiContext.Provider} value=${api}><${KostenView} heute="2026-12-01" /><//>`);
  await warte();
  return el;
}
const leser = () => { const seed = demoSeed(); seed.erlaubte_nutzer = [{ email: 'demo@example.org', kosten: 'lesen' }]; return seed; };
const mitEinstellung = (seed, schluessel, wert) => {
  seed.kosten_einstellungen = seed.kosten_einstellungen.map((x) => (x.schluessel === schluessel ? { ...x, wert } : x));
  return seed;
};

describe('Kosten-Übersicht', () => {
  it('große Zahl „Ausgegeben“, darunter Budget, Prognose und Offen; keine Reiter mehr', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    expect(el.querySelector('.seitenkopf h1').textContent).toBe('Kosten');
    const g = el.querySelector('.k-gross');
    expect(g.textContent).toContain('Ausgegeben');
    expect(g.querySelector('.k-zahl').textContent).toBe('20.100 €');
    expect(g.querySelector('[data-wert="budget"]').textContent).toContain('300.000 €');
    expect(g.querySelector('[data-wert="prognose"]').textContent).toContain('250.000 €');
    expect(g.querySelector('[data-wert="offen"]').textContent).toContain('50.000 €');
    expect(g.querySelector('[data-wert="offen"]').classList.contains('negativ')).toBe(false);
    expect(el.querySelector('.k-reiter')).toBeNull();
    expect(el.querySelector('[data-tab]')).toBeNull();
  });

  it('Offen negativ wird rot; Finanzierung zeigt, was der Zuschuss decken könnte', async () => {
    const el = await zeige(createMemoryApi({ seed: mitEinstellung(demoSeed(), 'budget_gesamt', 240000) }));
    const offen = el.querySelector('[data-wert="offen"]');
    expect(offen.classList.contains('negativ')).toBe(true);
    expect(offen.textContent).toContain('−10.000 €');
    const f = el.querySelector('.k-finanzierung');
    expect(f.textContent).toContain('Eigenes Budget');
    expect(f.textContent).toContain('240.000 €');
    expect(f.textContent).toContain('Möglicher Zuschuss');
    expect(f.textContent).toContain('30.000 €');
    expect(f.textContent).toContain('Erhalten');
    expect(f.textContent).toContain('10.000 €');
    expect(f.textContent).toContain('Zuschuss könnte bis 10.000 € decken');
  });

  it('ohne Fehlbetrag keine Deckungszeile', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    expect(el.querySelector('.k-finanzierung').textContent).not.toContain('decken');
  });

  it('Warnkarte mit dem wichtigsten Hinweis führt zur Hinweisseite', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    const w = el.querySelector('a.k-warnung');
    expect(w.getAttribute('href')).toBe('#/kosten?seite=hinweise');
    expect(w.textContent).toContain('Skonto');
  });

  it('Gewerkliste vollständig, größte Überschreitung zuerst, mit Prozent und Nachtrag-Zeile', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    const zeilen = [...el.querySelectorAll('.k-gewerke button.k-gewerk')];
    expect(zeilen[0].dataset.gewerk).toBe('k2');
    expect(zeilen[0].textContent).toContain('Holzbau');
    expect(zeilen[0].textContent).toContain('+23.000 €');
    expect(zeilen.length).toBe(12); // Maler ohne Budget und ohne Kosten fehlt
    const statik = el.querySelector('[data-gewerk="k12"]');
    expect(statik.textContent).toContain('davon Nachtrag 800 €');
    const bad = el.querySelector('[data-gewerk="k7"]');
    expect(bad.textContent).toContain('100 %');
    expect(bad.querySelector('.k-ampelbalken')).toBeTruthy();
  });

  it('Verwaltung und Auswertungen als Listenzeilen mit Links; ungeprüfte Belege gezählt', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    const links = [...el.querySelectorAll('a.listenzeile')].map((a) => a.getAttribute('href'));
    for (const s of ['belege', 'angebote', 'einstellungen', 'diagramm', 'steuer', 'verpflichtung', 'simulation', 'spartipps'])
      expect(links).toContain(`#/kosten?seite=${s}`);
    const belege = el.querySelector('a.listenzeile[href="#/kosten?seite=belege"]');
    expect(belege.textContent).toContain('1 ungeprüft');
  });

  it('Zuletzt: die fünf neuesten Belege, ungeprüfte markiert', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    const z = [...el.querySelectorAll('.k-zuletzt [data-beleg]')];
    expect(z.map((x) => x.dataset.beleg)).toEqual(['kb5', 'kb6', 'kb4', 'kb3', 'kb2']);
    expect(z[0].querySelector('.k-chip.warn')).toBeTruthy();
    expect(z[1].querySelector('.k-chip.warn')).toBeNull();
  });

  it('„＋ Beleg“ nur für Bearbeiter; Leser sieht „nur lesen“', async () => {
    let el = await zeige(createMemoryApi({ seed: demoSeed() }));
    expect(el.querySelector('button.fab.breit.neuer-beleg')).toBeTruthy();
    document.body.innerHTML = '';
    el = await zeige(createMemoryApi({ seed: leser() }));
    expect(el.querySelector('button.neuer-beleg')).toBeNull();
    expect(el.querySelector('.seitenkopf').textContent).toContain('nur lesen');
  });
});

describe('Zahlen', () => {
  it('Zahlen lesen', () => {
    expect(zahlLesen('1.234,56')).toBe(1234.56);
    expect(zahlLesen('1234.5')).toBe(1234.5);
    expect(zahlLesen('5.000')).toBe(5000);
    expect(zahlLesen('1.250.000')).toBe(1250000);
    expect(zahlLesen('0.250')).toBe(0.25);
    expect(zahlLesen('')).toBeNull();
    expect(zahlLesen('abc')).toBeNaN();
  });
});
