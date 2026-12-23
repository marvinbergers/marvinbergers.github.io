// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, click, byText, type } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { GewerkeView } from '../../bautagebuch/js/ui/Gewerke.js';

const warte = async () => { for (let i = 0; i < 6; i++) await flush(); };
const HEUTE = '2026-12-09';
beforeEach(() => { localStorage.clear(); sessionStorage.clear(); document.body.innerHTML = ''; location.hash = '#/gewerke'; });

export function seed(extra = {}) {
  return {
    erlaubte_nutzer: [{ email: 'demo@example.org', kosten: 'bearbeiten' }],
    personen: [{ id: 'pa', name: 'Person A', stunden_pro_woche: 15 }, { id: 'pb', name: 'Person B', stunden_pro_woche: 15 }],
    kosten_gewerke: [
      { id: 'h', bereich: 'Rohbau', name: 'Holzbau', start: '2027-03-01', ende: '2027-04-30' },
      { id: 'b', bereich: 'Rohbau', name: 'Bodenplatte', start: '2027-02-01', ende: '2027-02-28', fertig_am: '2027-02-27' },
      { id: 'f', bereich: 'Rohbau', name: 'Fassade', status: 'enthalten', enthalten_in: 'h', start: '2027-04-01', ende: '2027-04-30' },
      { id: 'k', bereich: 'Ausstattung', name: 'Küche', status: 'optional', start: '2027-07-01', ende: '2027-07-31' },
      { id: 'e', bereich: 'Technik', name: 'Elektro', eigenleistung: true, start: '2027-05-01', aufwand_stunden: 120 },
      { id: 'n', bereich: 'Erwerb', name: 'Notar' },
      { id: 'v', bereich: 'Nebenkosten', name: 'Versicherung' },
    ],
    kosten_fristen: [
      { id: 'f1', gewerk_id: 'h', datum: '2026-12-15', text: 'beauftragen' },
      { id: 'f2', gewerk_id: 'v', datum: '2027-01-20', text: 'abschließen' },
      { id: 'f3', gewerk_id: 'h', datum: '2026-12-02', text: 'Angebote', erledigt_am: '2026-12-02' },
      { id: 'f6', gewerk_id: 'b', datum: '2026-10-01', text: 'Bodengutachten', erledigt_am: '2026-10-01' },
      { id: 'f4', gewerk_id: 'k', datum: '2027-03-01', text: 'bestellen' },
      { id: 'f5', gewerk_id: 'e', datum: '2027-04-01', text: 'Material' },
    ],
    kosten_angebote: [{ gewerk_id: 'h', firma: 'Holz Beispiel', status: 'beauftragt', betrag: 1 }],
    ...extra,
  };
}
export async function zeige(s = seed()) {
  const api = createMemoryApi({ me: { email: 'demo@example.org' }, seed: s });
  const el = mount(html`<${ApiContext.Provider} value=${api}><${GewerkeView} heute=${HEUTE} /><//>`);
  await warte();
  return { el, api };
}
const zeilenNamen = (el) => [...el.querySelectorAll('.gw-zeile .gw-name')].map((n) => n.textContent.trim());

describe('Gewerke-Übersicht', () => {
  it('Kopf nennt die nächste Frist', async () => {
    const { el } = await zeige();
    expect(el.querySelector('.seitenkopf h1').textContent).toBe('Gewerke');
    expect(el.querySelector('.gw-kopf').textContent).toContain('nächste Frist in 6 Tagen');
  });
  it('Kopf warnt bei überfälliger Frist', async () => {
    const s = seed(); s.kosten_fristen.push({ id: 'alt', gewerk_id: 'h', datum: '2026-12-01', text: 'Maße' });
    const { el } = await zeige(s);
    const w = el.querySelector('.gw-kopf .warn');
    expect(w.textContent).toBe('1 Frist überfällig');
  });
  it('Zeitplan: eine Zeile je geplantem Gewerk, nach Start sortiert, mit errechnetem Ende', async () => {
    const { el } = await zeige();
    expect(zeilenNamen(el)).toEqual(['Bodenplatte', 'Holzbau', 'Fassade', 'Elektro', 'Küche']);
    expect(el.querySelector('.gw-monate span').textContent).toBe('Dez');
    expect(el.querySelectorAll('.gw-heute').length).toBeGreaterThan(0);
    const elektro = el.querySelector('.gw-zeile[data-gewerk="e"] .gw-balken');
    expect(elektro.getAttribute('title')).toContain('28.05.2027');
  });
  it('Balken zeigen die Art', async () => {
    const { el } = await zeige();
    const k = (id) => el.querySelector(`.gw-zeile[data-gewerk="${id}"] .gw-balken`).classList;
    expect(k('e').contains('eigen')).toBe(true);
    expect(k('f').contains('enthalten')).toBe(true);
    expect(k('k').contains('optional')).toBe(true);
    expect(k('b').contains('fertig')).toBe(true);
    expect(k('h').length).toBe(1);
  });
  it('Rauten für Fristen, erledigte grau', async () => {
    const { el } = await zeige();
    const r = [...el.querySelectorAll('.gw-zeile[data-gewerk="h"] .gw-raute')];
    expect(r).toHaveLength(2);
    expect(r.filter((x) => x.classList.contains('erledigt'))).toHaveLength(1);
  });
  it('erledigte Frist vor Beginn der Achse wird nicht an den Rand gezeichnet', async () => {
    const { el } = await zeige();
    expect(el.querySelectorAll('.gw-zeile[data-gewerk="b"] .gw-raute')).toHaveLength(0);
  });
  it('Nächste Fristen: höchstens drei, überfällige zuerst', async () => {
    const s = seed(); s.kosten_fristen.push({ id: 'alt', gewerk_id: 'h', datum: '2026-12-01', text: 'Maße' });
    const { el } = await zeige(s);
    const zeilen = [...el.querySelectorAll('.gw-fristen .gw-frist')];
    expect(zeilen).toHaveLength(3);
    expect(zeilen[0].textContent).toContain('Holzbau: Maße');
    expect(zeilen[0].querySelector('.gw-datum').classList.contains('bald')).toBe(true);
    expect(zeilen[1].textContent).toContain('Holzbau: beauftragen');
    expect(zeilen[1].textContent).toContain('in 6 Tagen');
    await click(byText(el, '.gw-fristen button', 'Alle Fristen'));
    expect(el.querySelectorAll('.gw-fristen .gw-frist')).toHaveLength(5);
  });
  it('Noch nicht geplant: Gewerke ohne Start, auch mit Frist', async () => {
    const { el } = await zeige();
    const d = el.querySelector('.gw-ungeplant');
    expect(d.querySelector('summary').textContent).toContain('Noch nicht geplant (2)');
    expect(d.textContent).toContain('Versicherung');
    expect(el.querySelector('.gw-fristen').textContent).toContain('Versicherung: abschließen');
  });
  it('ohne Wochenstunden: Eigenleistung ohne Ende, mit Hinweis', async () => {
    const { el } = await zeige(seed({ personen: [{ id: 'pa', name: 'Person A', stunden_pro_woche: 0 }] }));
    const b = el.querySelector('.gw-zeile[data-gewerk="e"] .gw-balken');
    expect(b.classList.contains('ohne-ende')).toBe(true);
    expect(b.getAttribute('title')).toContain('keine Wochenstunden');
  });
  it('Tipp auf eine Zeile öffnet das Gewerk', async () => {
    const { el } = await zeige();
    await click(el.querySelector('.gw-zeile[data-gewerk="h"]'));
    await warte();
    expect(document.querySelector('.blatt .blatt-kopf b').textContent).toBe('Holzbau');
  });
});

const aendere = async (input, wert) => { input.value = wert; input.dispatchEvent(new Event('change', { bubbles: true })); await warte(); };
const blatt = () => document.querySelector('.blatt');
async function oeffne(id, s = seed()) {
  const r = await zeige(s);
  const z = r.el.querySelector(`.gw-zeile[data-gewerk="${id}"]`) ?? [...r.el.querySelectorAll('.gw-ungeplant-zeile')].find((b) => b.textContent.includes(s.kosten_gewerke.find((g) => g.id === id).name));
  await click(z); await warte();
  return r;
}
const gewerk = async (api, id) => (await api.list('kosten_gewerke')).find((g) => g.id === id);

describe('Gewerk-Blatt', () => {
  it('zeigt Stand, Firma und Untertitel', async () => {
    await oeffne('h');
    expect(blatt().querySelector('.gw-stand').textContent).toBe('beauftragt');
    expect(blatt().textContent).toContain('Holz Beispiel');
    expect(blatt().querySelector('.untertitel').textContent).toContain('Rohbau');
    document.body.innerHTML = '';
    await oeffne('f');
    expect(blatt().querySelector('.untertitel').textContent).toContain('enthalten in Holzbau');
  });
  it('Zeitraum monatsgenau, auf Wunsch taggenau', async () => {
    const { api } = await oeffne('n');
    const start = blatt().querySelector('input[name=start]');
    expect(start.type).toBe('month');
    await aendere(start, '2027-03');
    expect((await gewerk(api, 'n')).start).toBe('2027-03-01');
    await aendere(blatt().querySelector('input[name=ende]'), '2027-04');
    expect((await gewerk(api, 'n')).ende).toBe('2027-04-30');
    await click(blatt().querySelector('input[name=genau]'));
    expect(blatt().querySelector('input[name=start]').type).toBe('date');
  });
  it('Ende vor Start wird nicht gespeichert', async () => {
    const { api } = await oeffne('h');
    await aendere(blatt().querySelector('input[name=ende]'), '2027-01');
    expect((await gewerk(api, 'h')).ende).toBe('2027-04-30');
    expect(blatt().textContent).toContain('Ende liegt vor dem Start');
  });
  it('Eigenleistung: Aufwand, errechnetes Ende, gesetztes Ende mit fehlenden Stunden', async () => {
    const { api } = await oeffne('e');
    expect(blatt().querySelector('input[name=aufwand]').value).toBe('120');
    expect(blatt().textContent).toContain('Ende errechnet: 28.05.2027');
    await click(blatt().querySelector('input[name=genau]'));
    await aendere(blatt().querySelector('input[name=ende]'), '2027-05-14');
    expect((await gewerk(api, 'e')).ende).toBe('2027-05-14');
    expect(blatt().textContent).toContain('fehlen ca. 60 Stunden');
    await click(byText(blatt(), 'button', 'Ende wieder errechnen'));
    expect((await gewerk(api, 'e')).ende).toBe(null);
    await aendere(blatt().querySelector('input[name=aufwand]'), '60');
    expect(Number((await gewerk(api, 'e')).aufwand_stunden)).toBe(60);
  });
  it('Fristen anlegen, abhaken, wieder öffnen, löschen', async () => {
    const { api } = await oeffne('h');
    await aendere(blatt().querySelector('input[name=frist-datum]'), '2027-01-10');
    await type(blatt().querySelector('input[name=frist-text]'), 'Statik prüfen');
    await click(byText(blatt(), 'button', 'Frist hinzufügen'));
    const neu = (await api.list('kosten_fristen')).find((f) => f.text === 'Statik prüfen');
    expect(neu).toMatchObject({ gewerk_id: 'h', datum: '2027-01-10' });
    await click(blatt().querySelector('[data-frist="f1"] .gw-haken'));
    expect((await api.list('kosten_fristen')).find((f) => f.id === 'f1').erledigt_am).toBe('2026-12-09');
    await click(blatt().querySelector('[data-frist="f1"] .gw-haken'));
    expect((await api.list('kosten_fristen')).find((f) => f.id === 'f1').erledigt_am).toBe(null);
    await click(blatt().querySelector('[data-frist="f1"] [aria-label="Frist löschen"]'));
    expect((await api.list('kosten_fristen')).some((f) => f.id === 'f1')).toBe(false);
  });
  it('Ausführung umschalten: Firma ↔ Eigenleistung', async () => {
    const { api } = await oeffne('h');
    const knopf = (t) => blatt().querySelector(`.gw-ausfuehrung button[data-wert="${t}"]`);
    expect(knopf('firma').getAttribute('aria-pressed')).toBe('true');
    expect(blatt().querySelector('input[name=aufwand]')).toBeNull();
    await click(knopf('eigen'));
    expect((await gewerk(api, 'h')).eigenleistung).toBe(true);
    expect(knopf('eigen').getAttribute('aria-pressed')).toBe('true');
    expect(blatt().querySelector('input[name=aufwand]')).not.toBeNull();
    await click(knopf('firma'));
    expect((await gewerk(api, 'h')).eigenleistung).toBe(false);
  });
  it('Ausführung ohne Kosten-Rechte nur als Text', async () => {
    await oeffne('e', seed({ erlaubte_nutzer: [{ email: 'demo@example.org', kosten: 'lesen' }] }));
    expect(blatt().querySelector('.gw-ausfuehrung button')).toBeNull();
    expect(blatt().querySelector('.gw-ausfuehrung').textContent).toContain('Eigenleistung');
  });
  it('fertig markieren und aufheben', async () => {
    const { api } = await oeffne('h');
    await click(byText(blatt(), 'button', 'Als fertig markieren'));
    expect((await gewerk(api, 'h')).fertig_am).toBe('2026-12-09');
    await click(byText(blatt(), 'button', 'fertig aufheben'));
    expect((await gewerk(api, 'h')).fertig_am).toBe(null);
  });
  it('Kosten ansehen springt zum Gewerk in Kosten', async () => {
    await oeffne('h');
    await click(byText(blatt(), 'button', 'Kosten ansehen'));
    expect(location.hash).toBe('#/kosten?gewerk=h');
  });
  it('ohne Kosten-Rechte nur lesen', async () => {
    await oeffne('h', seed({ erlaubte_nutzer: [{ email: 'demo@example.org', kosten: 'lesen' }] }));
    expect(blatt().querySelector('input')).toBeNull();
    expect([...blatt().querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.textContent.trim()).filter((t) => t !== 'Schließen' && t !== 'Kosten ansehen')).toEqual([]);
    expect(blatt().textContent).toContain('01.03.2027 – 30.04.2027');
    expect(document.querySelector('.gw-wochenstunden input')).toBeNull();
  });
});

describe('Wochenstunden', () => {
  it('zeigt und ändert die Stunden je Person', async () => {
    const { el, api } = await zeige();
    const k = el.querySelector('.gw-wochenstunden');
    expect(k.textContent).toContain('30 h/Woche');
    await aendere(k.querySelector('input[name="stunden-pa"]'), '20');
    expect((await api.list('personen')).find((p) => p.id === 'pa').stunden_pro_woche).toBe(20);
    expect(el.querySelector('.gw-wochenstunden').textContent).toContain('35 h/Woche');
  });
});
