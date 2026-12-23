// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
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
  it('Bearbeiter sieht ＋ Angebot und Beleg, Leser nicht', async () => {
    const { blatt } = await oeffneStatik();
    expect(byText(blatt, 'button', '＋ Angebot')).toBeTruthy();
    const beleg = () => [...document.querySelectorAll('.blatt button')].filter((b) => b.textContent.trim() === 'Beleg').length;
    expect(beleg()).toBe(1);
    document.body.innerHTML = '';
    const el = await zeige(createMemoryApi({ seed: leser() }));
    await click(el.querySelector('[data-gewerk="k12"]'));
    expect(byText(document.querySelector('.blatt'), 'button', '＋ Angebot')).toBeUndefined();
    expect(beleg()).toBe(0);
  });
  it('Zurück-Taste schließt nur das Pop-up', async () => {
    await oeffneStatik();
    history.back();
    await vi.waitFor(() => expect(document.querySelector('.blatt')).toBeNull());
    expect(location.hash).toBe('#/kosten');
  });
});

const blatt = () => document.querySelector('.blatt');
const feld = (n) => blatt().querySelector(`[name="${n}"]`);
async function waehle(sel, wert) { sel.value = wert; sel.dispatchEvent(new Event('change', { bubbles: true })); await flush(); }
async function absenden() { blatt().querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await warte(); }

describe('Kosten-Unterseiten', () => {
  let origClick;
  beforeEach(() => { origClick = HTMLInputElement.prototype.click; });
  afterEach(() => { HTMLInputElement.prototype.click = origClick; });

  it('Alle Belege: Zurück-Link, Filter, Tipp öffnet Formular im Pop-up, als geprüft markieren', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api, '#/kosten?seite=belege');
    expect(el.querySelector('a.pille.zurueck').getAttribute('href')).toBe('#/kosten');
    expect(el.querySelector('h1').textContent).toBe('Alle Belege');
    expect(el.querySelectorAll('.k-eintrag').length).toBe(6);
    await click(el.querySelector('[data-filter="ungeprueft"]'));
    expect(el.querySelectorAll('.k-eintrag').length).toBe(1);
    await click(el.querySelector('[data-eintrag="kb5"]'));
    expect(blatt().querySelector('form.k-formular')).toBeTruthy();
    expect(feld('partei')).toBeNull();
    expect(feld('bezahlt_von')).toBeNull();
    expect(byText(blatt(), '.k-chip', 'Nachtrag')).toBeTruthy();
    await click(blatt().querySelector('[data-pruefen]'));
    await warte();
    expect((await api.list('kosten_belege')).find((b) => b.id === 'kb5').geprueft).toBe(true);
    expect(blatt()).toBeNull();
  });

  it('Link aus „Zuletzt“ öffnet den Beleg direkt', async () => {
    await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=belege&beleg=kb6');
    expect(feld('firma').value).toBe('Trockenbau Beispiel');
  });

  it('＋ Beleg: zuerst Foto oder ohne Foto; ohne Foto → Formular → gespeichert ohne Partei', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('button.neuer-beleg'));
    expect(blatt().getAttribute('aria-label')).toBe('Neuer Beleg');
    expect(byText(blatt(), 'button', 'Foto aufnehmen')).toBeTruthy();
    await click(byText(blatt(), 'button', 'Ohne Foto'));
    await type(feld('firma'), 'Baumarkt');
    await type(feld('betrag'), '49,90');
    await waehle(feld('gewerk_id'), 'k5');
    await absenden();
    const b = (await api.list('kosten_belege')).find((x) => x.firma === 'Baumarkt');
    expect(b).toMatchObject({ betrag: 49.9, gewerk_id: 'k5', zur_verpflichtung: null, geprueft: true });
    expect(b.partei).toBeUndefined();
    expect(b.bezahlt_von).toBeUndefined();
    expect(blatt()).toBeNull();
  });

  it('＋ Beleg mit Foto: Kamera liefert Bild, es hängt am neuen Beleg', async () => {
    HTMLInputElement.prototype.click = function () {
      if (this.type !== 'file') return origClick.call(this);
      expect(this.getAttribute('capture')).toBe('environment');
      Object.defineProperty(this, 'files', { value: [new File(['x'], 'bon.jpg', { type: 'image/jpeg' })], configurable: true });
      setTimeout(() => this.dispatchEvent(new Event('change')), 0);
    };
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('button.neuer-beleg'));
    await click(byText(blatt(), 'button', 'Foto aufnehmen'));
    await warte();
    expect(blatt().textContent).toContain('bon.jpg');
    await type(feld('firma'), 'Bon');
    await type(feld('betrag'), '12');
    await absenden();
    const b = (await api.list('kosten_belege')).find((x) => x.firma === 'Bon');
    expect(b.dokument_name).toBe('bon.jpg');
    expect(b.dokument_key).toMatch(/^belege\/\d{4}\/.+-bon\.jpg$/);
  });

  it('Gewerk-Pop-up: ＋ Angebot ist mit dem Gewerk vorbelegt', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('[data-gewerk="k12"]'));
    await click(byText(blatt(), 'button', '＋ Angebot'));
    const formBlatt = [...document.querySelectorAll('.blatt')].at(-1);
    expect(formBlatt.getAttribute('aria-label')).toBe('Neues Angebot');
    expect(formBlatt.querySelector('[name="gewerk_id"]').value).toBe('k12');
    expect(formBlatt.querySelector('[name="partei"]')).toBeNull();
    await type(formBlatt.querySelector('[name="firma"]'), 'Zweitstatik');
    await type(formBlatt.querySelector('[name="betrag"]'), '1.000');
    formBlatt.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await warte();
    expect((await api.list('kosten_angebote')).find((a) => a.firma === 'Zweitstatik')).toMatchObject({ gewerk_id: 'k12', betrag: 1000, status: 'Angebot' });
  });

  it('Kosten-Einstellungen: Felder ohne Parteien, Zuschuss anlegen, Gewerk anlegen', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api, '#/kosten?seite=einstellungen');
    const form = el.querySelector('form.k-formular');
    expect(form.querySelector('[name="zuschuss_moeglich"]').value).toBe('30000');
    for (const n of ['topf_wir', 'flaeche_wir', 'name_wir']) expect(form.querySelector(`[name="${n}"]`)).toBeNull();
    expect(el.querySelector('.k-zuschuesse').textContent).toContain('10.000 €');
    await click(byText(el, 'button', '＋ Zuschuss'));
    await type(feld('betrag'), '2.500');
    await type(feld('notiz'), 'Zweite Rate');
    await absenden();
    expect((await api.list('kosten_zuschuesse')).map((z) => z.betrag).sort()).toEqual([10000, 2500].sort());
    await click(byText(el, 'button', '＋ Gewerk'));
    await type(feld('name'), 'Garten');
    await type(feld('budget'), '4.000');
    await absenden();
    expect((await api.list('kosten_gewerke')).find((g) => g.name === 'Garten')).toMatchObject({ budget: 4000, bereich: 'Ausbau' });
  });

  it('Ausbauverpflichtung: Prüfliste mit Ja setzt den Haken', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api, '#/kosten?seite=verpflichtung');
    expect(el.querySelector('h1').textContent).toBe('Ausbauverpflichtung');
    expect(el.textContent).toContain('150.000 €');
    expect(el.textContent).toContain('6.000 €'); // Trockenbau-Abschlag zählt über das Gewerk
    const zeile = el.querySelector('[data-pruefen-beleg="kb4"]');
    await click(byText(zeile, 'button', 'Ja'));
    await warte();
    expect((await api.list('kosten_belege')).find((b) => b.id === 'kb4').zur_verpflichtung).toBe(true);
    expect(el.querySelector('[data-pruefen-beleg="kb4"]')).toBeNull();
  });

  it('Was wäre, wenn: Verschieben ohne Partei, Übernehmen erst nach Bestätigung', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api, '#/kosten?seite=simulation');
    await waehle(el.querySelector('select[name="von"]'), 'k10');
    await waehle(el.querySelector('select[name="nach"]'), 'k2');
    expect(el.querySelector('select[name="vonP"]')).toBeNull();
    await type(el.querySelector('input[name="betrag"]'), '5.000');
    await click(byText(el, 'button', 'Verschieben'));
    expect(el.querySelector('.k-schritte').textContent).toContain('5.000 €');
    expect((await api.list('kosten_gewerke')).find((g) => g.id === 'k10').budget).toBe(25000);
    await click(el.querySelector('[data-uebernehmen]'));
    expect(document.querySelector('.bestaetigung')).toBeTruthy();
    await click(document.querySelector('.bestaetigung button.primaer'));
    await warte();
    const g = await api.list('kosten_gewerke');
    expect(g.find((x) => x.id === 'k10').budget).toBe(20000);
    expect(g.find((x) => x.id === 'k2').budget).toBe(40000);
    expect(sessionStorage.getItem('bautagebuch-kosten-sim')).toBeNull();
  });

  it('Spartipps: erstellen und probeweise einsetzen führt zur Simulation', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=spartipps');
    await click(el.querySelector('[data-spartipps]'));
    await warte();
    expect(el.querySelector('.k-tipps ol').textContent).toContain('Küche');
    await click(byText(el.querySelector('.k-tipps'), 'button', 'probeweise'));
    expect(location.hash).toBe('#/kosten?seite=simulation');
    expect(JSON.parse(sessionStorage.getItem('bautagebuch-kosten-sim')).tipps).toHaveLength(1);
  });

  it('Hinweise, Diagramm und Steuer haben eigene Seiten', async () => {
    let el = await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=hinweise');
    expect(el.querySelector('.k-hinweise').textContent).toContain('Skonto');
    document.body.innerHTML = '';
    el = await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=diagramm');
    expect(el.querySelector('[data-bereich]')).toBeTruthy();
    expect(el.querySelector('.k-linie svg path')).toBeTruthy();
    document.body.innerHTML = '';
    el = await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=steuer');
    expect(el.textContent).toContain('förderfähige Kosten');
  });

  it('Leser: keine Eingaben auf den Unterseiten', async () => {
    let el = await zeige(createMemoryApi({ seed: leser() }), '#/kosten?seite=belege');
    expect(byText(el, 'button', '＋ Beleg')).toBeUndefined();
    await click(el.querySelector('[data-eintrag="kb5"]'));
    expect(feld('firma').disabled).toBe(true);
    expect(blatt().querySelector('[data-pruefen]')).toBeNull();
    document.body.innerHTML = '';
    el = await zeige(createMemoryApi({ seed: leser() }), '#/kosten?seite=verpflichtung');
    expect(byText(el, 'button', 'Ja')).toBeUndefined();
    document.body.innerHTML = '';
    el = await zeige(createMemoryApi({ seed: leser() }), '#/kosten?seite=einstellungen');
    expect(byText(el, 'button', '＋ Zuschuss')).toBeUndefined();
    expect(el.querySelector('[name="budget_gesamt"]').disabled).toBe(true);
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

describe('Gewerk-Status: optional / später und enthalten in …', () => {
  const oben = () => [...document.querySelectorAll('.blatt')].at(-1);
  const fld = (n) => oben().querySelector(`[name="${n}"]`);
  const senden = async () => { oben().querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); await warte(); };
  const mitStatus = () => {
    const seed = demoSeed();
    seed.kosten_gewerke = seed.kosten_gewerke.map((g) => (g.id === 'k10' ? { ...g, status: 'optional' } : g));
    seed.kosten_gewerke.push({ id: 'k14', bereich: 'Rohbau', name: 'Fassade', budget: 18000, status: 'enthalten', enthalten_in: 'k2' });
    return seed;
  };
  it('Übersicht: eigene Zeile „Optional / später“ mit Summe', async () => {
    const el = await zeige(createMemoryApi({ seed: mitStatus() }));
    const z = el.querySelector('.k-gross .k-optional');
    expect(z.textContent).toContain('Optional / später');
    expect(z.textContent).toContain('25.000 €');
  });
  it('Gewerk-Seite zeigt, was darin mit abgedeckt ist', async () => {
    const el = await zeige(createMemoryApi({ seed: mitStatus() }));
    await click(el.querySelector('.k-gewerk[data-gewerk="k2"]'));
    expect(oben().querySelector('.k-enthaelt').textContent).toBe('Deckt auch Fassade ab – deren eigene Schätzung (18.000 €) zählt nicht mehr.');
  });
  it('#/kosten?gewerk=… öffnet das Gewerk direkt (Sprung aus der Gewerke-Übersicht)', async () => {
    await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?gewerk=k2');
    expect(oben().querySelector('.blatt-kopf b').textContent).toBe('Holzbau');
  });
  it('ohne optionale Gewerke keine Zeile', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    expect(el.querySelector('.k-gross .k-optional')).toBeNull();
  });
  it('Liste: ausgeklammerte Gewerke stehen unten mit Abzeichen statt Ampel', async () => {
    const el = await zeige(createMemoryApi({ seed: mitStatus() }));
    const zeilen = [...el.querySelectorAll('.k-gewerke-karte .k-gewerk')];
    const ids = zeilen.map((z) => z.dataset.gewerk);
    expect(ids.slice(-2).sort()).toEqual(['k10', 'k14']);
    const kueche = el.querySelector('.k-gewerk[data-gewerk="k10"]');
    expect(kueche.classList.contains('aus')).toBe(true);
    expect(kueche.textContent).toContain('optional');
    expect(el.querySelector('.k-gewerk[data-gewerk="k14"]').textContent).toContain('in Holzbau enthalten');
  });
  it('Gewerk bearbeiten: Status wählen, „enthalten in“ nur bei „enthalten“; Wechsel zurück leert es', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('.k-gewerk[data-gewerk="k3"]'));
    await click(byText(blatt(), 'button', 'Gewerk bearbeiten'));
    expect(fld('status').value).toBe('eingeplant');
    expect(fld('enthalten_in')).toBeNull();
    await waehle(fld('status'), 'enthalten');
    const opt = [...fld('enthalten_in').options].map((o) => o.textContent);
    expect(opt).toContain('Holzbau');
    expect(opt).not.toContain('Dach');
    await waehle(fld('enthalten_in'), 'k2');
    await senden();
    expect((await api.list('kosten_gewerke')).find((g) => g.id === 'k3')).toMatchObject({ status: 'enthalten', enthalten_in: 'k2' });
    await click(el.querySelector('.k-gewerk[data-gewerk="k3"]'));
    await click(byText(blatt(), 'button', 'Gewerk bearbeiten'));
    await waehle(fld('status'), 'optional');
    expect(fld('enthalten_in')).toBeNull();
    await senden();
    expect((await api.list('kosten_gewerke')).find((g) => g.id === 'k3')).toMatchObject({ status: 'optional', enthalten_in: null });
  });
  it('„enthalten“ ohne Auswahl wird nicht gespeichert', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('.k-gewerk[data-gewerk="k3"]'));
    await click(byText(blatt(), 'button', 'Gewerk bearbeiten'));
    await waehle(fld('status'), 'enthalten');
    await senden();
    expect(oben().querySelector('.fehler').textContent).toContain('enthalten in');
    expect((await api.list('kosten_gewerke')).find((g) => g.id === 'k3').status ?? 'eingeplant').toBe('eingeplant');
  });
});

describe('Beleg-Erkennung beim Hochladen', () => {
  let origClick;
  beforeEach(() => { origClick = HTMLInputElement.prototype.click; });
  afterEach(() => { HTMLInputElement.prototype.click = origClick; });
  const kamera = (name = 'bon.jpg', type = 'image/jpeg') => {
    HTMLInputElement.prototype.click = function () {
      if (this.type !== 'file') return origClick.call(this);
      Object.defineProperty(this, 'files', { value: [new File(['x'], name, { type })], configurable: true });
      setTimeout(() => this.dispatchEvent(new Event('change')), 0);
    };
  };
  const dateiFeld = async (name) => {
    const input = blatt().querySelector('input[name="datei"]');
    Object.defineProperty(input, 'files', { value: [new File(['y'], name, { type: 'application/pdf' })], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await warte();
  };
  const offen = () => { let fertig; const p = new Promise((r) => { fertig = r; }); return { p, fertig }; };
  const neuerBeleg = async (api) => { const el = await zeige(api); await click(el.querySelector('button.neuer-beleg')); return el; };
  const erkannt = (n) => feld(n).closest('label').classList.contains('erkannt');

  it('Foto → Daten erkannt, Formular vorbefüllt und markiert; gesendet werden nur Gewerk-Namen', async () => {
    kamera();
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(async () => ({ felder: { firma: 'Holz Meier', betrag: 1190.5, datum: '2026-11-30', gewerk_id: 'k5', art: 'Abschlag' } }));
    await neuerBeleg(api);
    await click(byText(blatt(), 'button', 'Foto aufnehmen'));
    await warte();
    expect(feld('firma').value).toBe('Holz Meier');
    expect(feld('betrag').value).toBe('1190,5');
    expect(feld('datum').value).toBe('2026-11-30');
    expect(feld('gewerk_id').value).toBe('k5');
    expect(feld('art').value).toBe('Abschlag');
    expect(erkannt('firma')).toBe(true);
    expect(erkannt('notiz')).toBe(false);
    expect(blatt().textContent).toContain('bitte prüfen');
    const a = api.belegLesen.mock.calls[0][0];
    expect(a).toMatchObject({ art: 'beleg', typ: 'image/jpeg' });
    expect(a.daten).toBeTruthy();
    expect(Object.keys(a.gewerke[0]).sort()).toEqual(['bereich', 'id', 'name']);
  });

  it('Getipptes bleibt stehen, nur leere Felder werden gefüllt', async () => {
    kamera();
    const o = offen();
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(() => o.p);
    await neuerBeleg(api);
    await click(byText(blatt(), 'button', 'Foto aufnehmen'));
    await warte();
    expect(blatt().textContent).toContain('Beleg wird gelesen');
    await type(feld('firma'), 'Eigene Firma');
    o.fertig({ felder: { firma: 'Holz Meier', betrag: 50 } });
    await warte();
    expect(feld('firma').value).toBe('Eigene Firma');
    expect(erkannt('firma')).toBe(false);
    expect(feld('betrag').value).toBe('50');
  });

  it('Fehler → Hinweis, Formular bleibt bedienbar und speichert', async () => {
    kamera();
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(async () => { throw new Error('502'); });
    await neuerBeleg(api);
    await click(byText(blatt(), 'button', 'Foto aufnehmen'));
    await warte();
    expect(blatt().textContent).toContain('selbst ausfüllen');
    await type(feld('firma'), 'Bon');
    await type(feld('betrag'), '12');
    blatt().querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await warte();
    expect((await api.list('kosten_belege')).some((x) => x.firma === 'Bon')).toBe(true);
  });

  it('neue Datei während des Lesens: altes Ergebnis wird verworfen', async () => {
    kamera();
    const erst = offen(); const zweit = offen();
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn().mockReturnValueOnce(erst.p).mockReturnValueOnce(zweit.p);
    await neuerBeleg(api);
    await click(byText(blatt(), 'button', 'Foto aufnehmen'));
    await warte();
    await dateiFeld('rechnung.pdf');
    expect(api.belegLesen.mock.calls[1][0].typ).toBe('application/pdf');
    zweit.fertig({ felder: { firma: 'Zweite' } });
    await warte();
    erst.fertig({ felder: { firma: 'Erste', betrag: 9 } });
    await warte();
    expect(feld('firma').value).toBe('Zweite');
    expect(feld('betrag').value).toBe('');
  });

  it('erster Schritt bietet „Datei wählen“ mit PDF', async () => {
    let accept;
    HTMLInputElement.prototype.click = function () {
      if (this.type !== 'file') return origClick.call(this);
      accept = this.accept;
      expect(this.hasAttribute('capture')).toBe(false);
      Object.defineProperty(this, 'files', { value: [new File(['%PDF'], 'r.pdf', { type: 'application/pdf' })], configurable: true });
      setTimeout(() => this.dispatchEvent(new Event('change')), 0);
    };
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(async () => ({ felder: { firma: 'PDF GmbH' } }));
    await neuerBeleg(api);
    await click(byText(blatt(), 'button', 'Datei wählen'));
    await warte();
    expect(accept).toContain('application/pdf');
    expect(feld('firma').value).toBe('PDF GmbH');
  });

  it('Vorgabe aus dem Gewerk-Pop-up gewinnt gegen den Vorschlag', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(async () => ({ felder: { firma: 'X', gewerk_id: 'k5' } }));
    const el = await zeige(api);
    await click(el.querySelector('[data-gewerk="k12"]'));
    await click(byText(blatt(), 'button', '＋ Angebot'));
    const oben = () => [...document.querySelectorAll('.blatt')].at(-1);
    const input = oben().querySelector('input[name="datei"]');
    Object.defineProperty(input, 'files', { value: [new File(['y'], 'a.pdf', { type: 'application/pdf' })], configurable: true });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await warte();
    expect(api.belegLesen.mock.calls[0][0].art).toBe('angebot');
    expect(oben().querySelector('[name="firma"]').value).toBe('X');
    expect(oben().querySelector('[name="gewerk_id"]').value).toBe('k12');
  });

  it('bestehender Beleg: neue Datei löst keine Erkennung aus', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    api.belegLesen = vi.fn(async () => ({ felder: { firma: 'X' } }));
    await zeige(api, '#/kosten?seite=belege&beleg=kb6');
    await dateiFeld('neu.pdf');
    expect(api.belegLesen).not.toHaveBeenCalled();
    expect(feld('firma').value).toBe('Trockenbau Beispiel');
  });
});

describe('Heute bezahlt', () => {
  it('offener Beleg: „✓ Heute bezahlt“ setzt das Datum und schließt', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    await zeige(api, '#/kosten?seite=belege&beleg=kb5');
    await click(blatt().querySelector('[data-bezahlt]'));
    await warte();
    expect((await api.list('kosten_belege')).find((b) => b.id === 'kb5').bezahlt_am).toBe('2026-12-01');
    expect(blatt()).toBeNull();
  });
  it('bezahlter Beleg und Leser: kein Knopf', async () => {
    await zeige(createMemoryApi({ seed: demoSeed() }), '#/kosten?seite=belege&beleg=kb6');
    expect(blatt().querySelector('[data-bezahlt]')).toBeNull();
    document.body.innerHTML = '';
    await zeige(createMemoryApi({ seed: leser() }), '#/kosten?seite=belege&beleg=kb5');
    expect(blatt().querySelector('[data-bezahlt]')).toBeNull();
  });
});
