// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText, type } from './helpers.js';
import { DayEntry } from '../../bautagebuch/js/ui/DayEntry.js';
import { Diary, TagebuchView } from '../../bautagebuch/js/ui/Diary.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
function apiMit(seed = {}) {
  const api = createMemoryApi({ me: { id: 'u1', email: 'a@example.org' }, seed: {
    personen: [{ id: 'pa', name: 'Person A', email: 'a@example.org', nutzer_id: 'u1', ist_nutzer: true }, { id: 'pb', name: 'Person B', ist_nutzer: true }],
    firmen: [{ id: 'f1', name: 'Elektro Muster' }],
    einstellungen: [{ schluessel: 'haus_koordinaten', wert: { lat: 51.6, lon: 6.2 } }],
    ...seed,
  } });
  api.fetchWeather = vi.fn(async () => ({ daily: { weather_code: [3], temperature_2m_min: [4], temperature_2m_max: [9], precipitation_sum: [0] } }));
  return api;
}
const mountDay = (api, datum = '2027-03-17') => mount(html`<${ApiContext.Provider} value=${api}><${DayEntry} datum=${datum} /><//>`);

beforeEach(() => { document.body.innerHTML = ''; });

describe('DayEntry', () => {
  const neuerEintrag = async (el) => { await click(el.querySelector('button.neuer-eintrag')); await settle(); return el.querySelector('.blatt'); };
  const waehle = async (el, sel, wert) => { const x = el.querySelector(sel); x.value = wert; x.dispatchEvent(new Event('change', { bubbles: true })); await settle(); };
  it('Eintrag über das Pop-up legt den Tag an, holt einmal das Wetter, zeigt den Verfasser', async () => {
    const api = apiMit();
    const el = mountDay(api); await settle();
    expect(el.textContent).toContain('Noch nichts eingetragen.');
    expect(el.querySelector('h1').textContent).toBe('Mittwoch, 17. März 2027');
    const b = await neuerEintrag(el);
    await type(b.querySelector('textarea[name=text]'), 'Schlitze im Bad gestemmt');
    await click(byText(b, 'button', 'Speichern'));
    await vi.waitFor(() => expect(el.querySelector('.blatt')).toBeNull()); await settle();
    const tage = await api.list('tage');
    expect(tage).toHaveLength(1);
    expect(tage[0].wetter.text).toBe('Bedeckt');
    expect(api.fetchWeather).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Schlitze im Bad gestemmt');
    expect(el.textContent).toContain('Person A');
    expect(el.querySelector('.wetter').textContent).toContain('automatisch');
  });

  it('Anwesenheit über das Pop-up, keine Warnung ohne Stunden', async () => {
    const api = apiMit();
    const el = mountDay(api); await settle();
    expect(el.textContent).toContain('Niemand eingetragen.');
    const b = await neuerEintrag(el);
    await click(b.querySelector('[data-art="anwesenheit"]'));
    await waehle(b, 'select[name=wer]', 'person:pb');
    await click(byText(b, 'button', 'Speichern'));
    await vi.waitFor(() => expect(el.querySelector('.blatt')).toBeNull()); await settle();
    const [a] = await api.list('anwesenheit');
    expect(a.person_id).toBe('pb');
    expect(a.stunden ?? null).toBeNull();
    expect(el.querySelector('.anwesend-zeile').textContent).toContain('Person B');
    expect(el.textContent).not.toMatch(/fehlt|unvollständig|bitte/i);
  });

  it('Stunden „ganzer Tag“ = 8 h, Summe in der Karte', async () => {
    const api = apiMit();
    const el = mountDay(api); await settle();
    const b = await neuerEintrag(el);
    await click(b.querySelector('[data-art="anwesenheit"]'));
    await waehle(b, 'select[name=wer]', 'person:pa');
    await waehle(b, 'select[name=stunden]', '8');
    await click(byText(b, 'button', 'Speichern'));
    await vi.waitFor(() => expect(el.querySelector('.blatt')).toBeNull()); await settle();
    expect((await api.list('anwesenheit'))[0].stunden).toBe(8);
    expect(el.querySelector('.anwesend-zeile').textContent).toContain('8 h');
    expect(el.querySelector('.anwesend-summe').textContent).toContain('8 h');
  });

  it('manuelles Wetter wird nicht mehr überschrieben', async () => {
    const api = apiMit({ tage: [{ id: 't', datum: '2027-03-17', wetter: { text: 'Sonnig' }, wetter_manuell: false }] });
    const el = mountDay(api); await settle();
    await click(byText(el, 'button', 'ändern'));
    await type(el.querySelector('input[name=wetter]'), 'Nebel, kalt');
    await click(byText(el, 'button', 'Übernehmen')); await settle();
    const [t] = await api.list('tage');
    expect(t).toMatchObject({ wetter_manuell: true });
    expect(t.wetter.text).toBe('Nebel, kalt');
    expect(api.fetchWeather).not.toHaveBeenCalled();
    expect(el.querySelector('.wetter').textContent).toContain('geändert');
  });

  it('zeigt die Fotos des Tages nach Stelle', async () => {
    const api = apiMit({ stellen: [{ id: 's1', name: 'Bad – Ostwand' }], fotos: [{ sha256: '1', tag: '2027-03-17', stelle_id: 's1' }, { sha256: '2', tag: '2027-03-17' }] });
    const el = mountDay(api); await settle();
    expect(el.textContent).toContain('2 Fotos');
    expect(el.textContent).toContain('Bad – Ostwand');
    expect(el.textContent).toContain('Eingang');
    expect(byText(el, 'button', 'Teilen')).toBeTruthy();
  });

  const mitEintraegen = () => apiMit({
    kosten_gewerke: [{ id: 'g1', bereich: 'Technik', name: 'Elektro' }],
    tage: [{ id: 't', datum: '2027-03-17', wetter: { text: 'Regen' } }],
    tag_abschnitte: [{ tag_id: 't', typ: 'lieferungen', text: 'Kabel geliefert' }, { tag_id: 't', typ: 'arbeiten', text: 'Dosen gesetzt', gewerk_id: 'g1' }],
    anwesenheit: [{ tag_id: 't', person_id: 'pa', stunden: 4 }],
    fotos: [{ sha256: '1', tag: '2027-03-17' }],
  });
  it('Eintrag zeigt Art und Gewerk, ohne Gewerk nur die Art; Tipp öffnet Bearbeiten', async () => {
    const el = mountDay(mitEintraegen()); await settle();
    expect([...el.querySelectorAll('.eintrag-art')].map((x) => x.textContent)).toEqual(['Arbeiten · Elektro', 'Lieferung']);
    expect(el.querySelector('.eintrag-zeile[data-typ="arbeiten"]')).toBeTruthy();
    await click(el.querySelector('.eintrag-zeile')); await settle();
    expect(el.querySelector('.blatt[aria-label="Eintrag bearbeiten"]')).toBeTruthy();
  });
  it('Tag löschen fragt erst und löscht Einträge und Anwesenheit, Fotos bleiben', async () => {
    const api = mitEintraegen();
    const el = mountDay(api); await settle();
    await click(el.querySelector('button.mehr'));
    await click(byText(el, '.menue button', 'Tag löschen'));
    expect(document.querySelector('[role=alertdialog][aria-label="Alle Einträge dieses Tages löschen?"]')).toBeTruthy();
    expect(await api.list('tag_abschnitte')).toHaveLength(2);
    await click(document.querySelector('.bestaetigung button.gefahr')); await settle();
    expect(await api.list('tag_abschnitte')).toHaveLength(0);
    expect(await api.list('anwesenheit')).toHaveLength(0);
    expect(await api.list('fotos')).toHaveLength(1);
  });
  it('Text kopieren', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const el = mountDay(mitEintraegen()); await settle();
    await click(el.querySelector('button.mehr'));
    await click(byText(el, '.menue button', 'Text kopieren'));
    const text = writeText.mock.calls[0][0];
    expect(text).toContain('Mittwoch, 17. März 2027');
    expect(text).toContain('Arbeiten · Elektro: Dosen gesetzt');
    expect(text).toContain('Lieferung: Kabel geliefert');
    expect(text).toContain('Person A 4 h');
    expect(el.textContent).toContain('Kopiert');
  });
});

describe('Diary', () => {
  it('listet nur Tage mit Inhalt oder Fotos, neueste zuerst', async () => {
    const api = apiMit({
      tage: [{ id: 't1', datum: '2027-03-17', wetter: { text: 'Regen' } }, { id: 't2', datum: '2027-03-19' }],
      tag_abschnitte: [{ tag_id: 't1', typ: 'arbeiten', text: 'Leitungen gelegt' }],
      fotos: [{ sha256: '1', tag: '2027-03-20' }],
    });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Diary} /><//>`); await settle();
    const tage = [...el.querySelectorAll('[data-tag]')].map((x) => x.dataset.tag);
    expect(tage).toEqual(['2027-03-20', '2027-03-17']);
  });
});

describe('Diary Übersicht', () => {
  const seed = () => ({
    kosten_gewerke: [{ id: 'g1', bereich: 'Technik', name: 'Elektro' }],
    tage: [{ id: 't1', datum: '2027-03-17', wetter: { text: 'Regen' } }],
    tag_abschnitte: [{ tag_id: 't1', typ: 'probleme', text: 'Rohr undicht', gewerk_id: 'g1' }],
    anwesenheit: [{ tag_id: 't1', person_id: 'pa', stunden: 8 }, { tag_id: 't1', firma_id: 'f1', stunden: null }],
    fotos: [{ sha256: '1', tag: '2027-03-15' }],
  });
  const zeige = async (api) => { const el = mount(html`<${ApiContext.Provider} value=${api}><${Diary} heute="2027-03-17" /><//>`); await settle(); return el; };
  it('Wochenleiste zeigt Punkt an Tagen mit Eintrag', async () => {
    const el = await zeige(apiMit(seed()));
    const tage = [...el.querySelectorAll('.wochentag')];
    expect(tage.map((t) => t.dataset.datum)).toEqual(['2027-03-15', '2027-03-16', '2027-03-17', '2027-03-18', '2027-03-19', '2027-03-20', '2027-03-21']);
    expect(el.querySelector('[data-datum="2027-03-17"]').classList.contains('heute')).toBe(true);
    expect(el.querySelector('[data-datum="2027-03-17"]').classList.contains('hat')).toBe(true);
    expect(el.querySelector('[data-datum="2027-03-15"]').classList.contains('hat')).toBe(true);
    expect(el.querySelector('[data-datum="2027-03-16"]').classList.contains('hat')).toBe(false);
  });
  it('Monats-Pille zeigt kurze Monatsnamen, damit der Kopf in eine Zeile passt', async () => {
    const el = mount(html`<${ApiContext.Provider} value=${apiMit(seed())}><${Diary} heute="2026-12-02" /><//>`); await settle();
    const texte = [...el.querySelectorAll('select.monat option')].map((o) => o.textContent);
    expect(texte).toContain('Dez. 2026');
    expect(texte).toContain('März 2027');
  });
  it('Wischen und Pfeile wechseln die Woche', async () => {
    const el = await zeige(apiMit(seed()));
    const leiste = el.querySelector('.wochenleiste');
    leiste.dispatchEvent(new MouseEvent('pointerdown', { clientX: 300, clientY: 10, bubbles: true }));
    leiste.dispatchEvent(new MouseEvent('pointerup', { clientX: 200, clientY: 12, bubbles: true }));
    await flush();
    expect(el.querySelector('.wochentag').dataset.datum).toBe('2027-03-22');
    await click(el.querySelector('button[aria-label="Vorige Woche"]'));
    await click(el.querySelector('button[aria-label="Vorige Woche"]'));
    expect(el.querySelector('.wochentag').dataset.datum).toBe('2027-03-08');
  });
  it('Karte zeigt Leute, Stunden, Gewerk und Problem; Monatspille', async () => {
    const el = await zeige(apiMit(seed()));
    const k = el.querySelector('.tag-karte[data-tag="2027-03-17"]');
    expect(k.textContent).toContain('2 · 8 h');
    expect(k.textContent).toContain('Elektro');
    expect(k.querySelector('.abz.problem')).toBeTruthy();
    expect(k.textContent).toContain('Rohr undicht');
    expect(el.querySelector('h1').textContent).toBe('Tagebuch');
    expect([...el.querySelectorAll('select.monat option')].map((o) => o.textContent)).toContain('März 2027');
    expect(el.querySelector('[data-monat="2027-03"] h3').textContent).toBe('März 2027');
  });
  it('＋ Eintrag öffnet das Pop-up für heute und lädt danach neu', async () => {
    const api = apiMit(seed());
    const el = await zeige(api);
    await click(el.querySelector('button.neuer-eintrag')); await settle();
    const b = el.querySelector('.blatt[role=dialog]');
    expect(b.textContent).toContain('17.03.2027');
    await type(b.querySelector('textarea[name=text]'), 'Estrich verlegt');
    await click(byText(b, 'button', 'Speichern')); await settle();
    await vi.waitFor(() => expect(el.querySelector('.blatt')).toBeNull());
    await settle();
    expect(el.querySelector('.tag-karte[data-tag="2027-03-17"]').textContent).toContain('Estrich verlegt');
  });
  it('Monatswahl bleibt beim gewählten Monat, auch wenn der 1. ein Sonntag ist', async () => {
    const el = await zeige(apiMit(seed()));
    const sel = el.querySelector('select.monat');
    const opt = document.createElement('option'); opt.value = '2026-03'; sel.appendChild(opt);
    sel.value = '2026-03'; sel.dispatchEvent(new Event('change', { bubbles: true })); await settle();
    expect(el.querySelector('select.monat').value).toBe('2026-03');
    expect([...el.querySelectorAll('.wochentag')].map((t) => t.dataset.datum)).toContain('2026-03-01');
  });
  it('Stunden-Zeile führt zur Unterseite', async () => {
    const el = await zeige(apiMit(seed()));
    const z = el.querySelector('a.listenzeile[href="#/tagebuch?stunden"]');
    expect(z.textContent).toContain('Stunden (Eigenleistung)');
    location.hash = '#/tagebuch?stunden';
    document.body.innerHTML = '';
    const s = mount(html`<${ApiContext.Provider} value=${apiMit(seed())}><${TagebuchView} /><//>`); await settle();
    expect(s.textContent).toContain('Nach Person');
    expect(s.textContent).toContain('Person A');
    expect(s.textContent).toContain('8 h');
    expect(s.querySelector('a.zurueck[href="#/tagebuch"]')).toBeTruthy();
    location.hash = '';
  });
});
