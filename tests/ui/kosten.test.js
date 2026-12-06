// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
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

describe('Gewerk-Pop-up', () => {
  async function oeffneStatik() {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    await click(el.querySelector('[data-gewerk="k12"]'));
    await warte();
    return { el, blatt: document.querySelector('.blatt') };
  }
  it('zeigt Name, Bereich, Mehrbetrag, Ampel-Balken und Zahlen Angebot · Bezahlt · davon Nachtrag', async () => {
    const { blatt } = await oeffneStatik();
    expect(blatt.getAttribute('aria-label')).toBe('Statik');
    expect(blatt.querySelector('.untertitel').textContent).toContain('Nebenkosten');
    expect(blatt.querySelector('.k-mehr').textContent).toContain('+800 €');
    expect(blatt.querySelector('.k-ampelbalken')).toBeTruthy();
    expect(blatt.querySelector('[data-zahl="angebot"]').textContent).toContain('6.800 €');
    expect(blatt.querySelector('[data-zahl="bezahlt"]').textContent).toContain('1.800 €');
    expect(blatt.querySelector('[data-zahl="nachtrag"]').textContent).toContain('900 €');
  });
  it('Belege mit Nachtrag-Abzeichen; Reiter wechseln zu Angeboten und Aufteilung', async () => {
    const { blatt } = await oeffneStatik();
    const reiter = [...blatt.querySelectorAll('[role="tab"]')].map((t) => t.textContent.trim());
    expect(reiter).toEqual(['Belege', 'Angebote', 'Aufteilung']);
    expect(blatt.querySelector('[data-eintrag="kb5"] .k-chip.nachtrag')).toBeTruthy();
    expect(blatt.querySelector('[data-eintrag="kb3"] .k-chip.nachtrag')).toBeNull();
    await click(byText(blatt, '[role="tab"]', 'Angebote'));
    expect(blatt.querySelectorAll('.k-eintrag').length).toBe(2);
    expect(blatt.textContent).toContain('Nachtrag beauftragt');
    await click(byText(blatt, '[role="tab"]', 'Aufteilung'));
    expect(blatt.querySelector('.k-balken')).toBeTruthy();
    expect(blatt.querySelector('.k-aufteilung').textContent).toContain('beauftragt');
  });
  it('Bearbeiter sieht ＋ Angebot und 📷 Beleg, Leser nicht', async () => {
    const { blatt } = await oeffneStatik();
    expect(byText(blatt, 'button', '＋ Angebot')).toBeTruthy();
    expect(byText(blatt, 'button', '📷 Beleg')).toBeTruthy();
    document.body.innerHTML = '';
    const el = await zeige(createMemoryApi({ seed: leser() }));
    await click(el.querySelector('[data-gewerk="k12"]'));
    expect(byText(document.querySelector('.blatt'), 'button', '＋ Angebot')).toBeUndefined();
  });
  it('Zurück-Taste schließt nur das Pop-up', async () => {
    await oeffneStatik();
    history.back();
    await vi.waitFor(() => expect(document.querySelector('.blatt')).toBeNull());
    expect(location.hash).toBe('#/kosten');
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
