// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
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
      { id: 'f3', gewerk_id: 'h', datum: '2026-11-01', text: 'Angebote', erledigt_am: '2026-11-02' },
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
