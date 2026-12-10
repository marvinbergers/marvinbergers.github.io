// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText, type } from './helpers.js';
import { EintragBlatt } from '../../bautagebuch/js/ui/EintragBlatt.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
function apiMit(seed = {}) {
  return createMemoryApi({ me: { id: 'u1' }, seed: {
    personen: [{ id: 'pa', name: 'Person A', nutzer_id: 'u1' }, { id: 'pb', name: 'Person B' }],
    firmen: [{ id: 'f1', name: 'Elektro Muster' }],
    kosten_gewerke: [{ id: 'g1', bereich: 'Technik', name: 'Elektro', sortierung: 1 }, { id: 'gn', bereich: 'Erwerb', name: 'Notar', sortierung: 2 }],
    ...seed,
  } });
}
async function oeffne(api, props = {}) {
  const p = { datum: '2027-03-17', onClose: vi.fn(), onGespeichert: vi.fn(), ...props };
  const el = mount(html`<${ApiContext.Provider} value=${api}><${EintragBlatt} ...${p} /><//>`);
  await settle();
  return { el, p };
}
const waehle = async (el, sel, wert) => { const s = el.querySelector(sel); s.value = wert; s.dispatchEvent(new Event('change', { bubbles: true })); await settle(); };

beforeEach(() => { document.body.innerHTML = ''; location.hash = '#/tagebuch?datum=2027-03-17'; });

describe('EintragBlatt', () => {
  it('speichert Arbeiten mit Gewerk', async () => {
    const api = apiMit();
    const { el, p } = await oeffne(api);
    expect(el.querySelector('.blatt[role=dialog]')).toBeTruthy();
    expect(el.querySelector('[data-art="arbeiten"]').getAttribute('aria-pressed')).toBe('true');
    await waehle(el, 'select[name=gewerk]', 'g1');
    await type(el.querySelector('textarea[name=text]'), 'Kabel gezogen');
    await click(byText(el, 'button', 'Speichern')); await settle();
    const [a] = await api.list('tag_abschnitte');
    expect(a).toMatchObject({ typ: 'arbeiten', text: 'Kabel gezogen', gewerk_id: 'g1' });
    expect((await api.list('tage'))[0].datum).toBe('2027-03-17');
    expect(p.onGespeichert).toHaveBeenCalled();
    await vi.waitFor(() => expect(p.onClose).toHaveBeenCalled());
  });
  it('Gewerk-Auswahl ohne Erwerb, ein zugeordnetes Gewerk bleibt wählbar', async () => {
    const api = apiMit({ tage: [{ id: 't', datum: '2027-03-17' }], tag_abschnitte: [{ id: 'a', tag_id: 't', typ: 'arbeiten', text: 'x', gewerk_id: 'gn' }] });
    const optionen = (el) => [...el.querySelectorAll('select[name=gewerk] option')].map((o) => o.textContent);
    const { el } = await oeffne(api);
    expect(optionen(el)).toEqual(['kein Gewerk', 'Elektro']);
    document.body.innerHTML = '';
    const { el: el2 } = await oeffne(api, { eintrag: (await api.list('tag_abschnitte'))[0] });
    expect(optionen(el2)).toContain('Notar');
  });
  it('ohne Gewerk wird kein gewerk_id geschickt', async () => {
    const api = apiMit();
    const insert = vi.spyOn(api, 'insert');
    const { el } = await oeffne(api);
    await click(el.querySelector('[data-art="lieferungen"]'));
    expect(byText(el, 'button', 'Speichern').disabled).toBe(true);
    await type(el.querySelector('textarea[name=text]'), 'Gipskarton');
    await click(byText(el, 'button', 'Speichern')); await settle();
    const aufruf = insert.mock.calls.find(([t]) => t === 'tag_abschnitte');
    expect(aufruf[1]).toMatchObject({ typ: 'lieferungen', text: 'Gipskarton' });
    expect('gewerk_id' in aufruf[1]).toBe(false);
  });
  it('Anwesenheit zweimal → eine Zeile, Stunden geändert', async () => {
    const api = apiMit();
    for (const h of ['8', '4']) {
      document.body.innerHTML = '';
      const { el } = await oeffne(api);
      await click(el.querySelector('[data-art="anwesenheit"]'));
      await waehle(el, 'select[name=wer]', 'person:pa');
      await waehle(el, 'select[name=stunden]', h);
      await click(byText(el, 'button', 'Speichern')); await settle();
    }
    const zeilen = await api.list('anwesenheit');
    expect(zeilen).toHaveLength(1);
    expect(zeilen[0]).toMatchObject({ person_id: 'pa', stunden: 4 });
  });
  it('Bearbeiten ändert Text, Löschen fragt erst', async () => {
    const api = apiMit({ tage: [{ id: 't1', datum: '2027-03-17' }], tag_abschnitte: [{ id: 'a1', tag_id: 't1', typ: 'probleme', text: 'alt' }] });
    const [eintrag] = await api.list('tag_abschnitte');
    let { el } = await oeffne(api, { eintrag });
    expect(el.querySelector('[data-art]')).toBeNull();
    const t = el.querySelector('textarea[name=text]');
    expect(t.value).toBe('alt');
    await type(t, 'neu');
    await click(byText(el, 'button', 'Speichern')); await settle();
    expect((await api.list('tag_abschnitte'))[0].text).toBe('neu');
    document.body.innerHTML = '';
    ({ el } = await oeffne(api, { eintrag: (await api.list('tag_abschnitte'))[0] }));
    await click(byText(el, 'button', 'Löschen'));
    expect(document.querySelector('[role=alertdialog][aria-label="Eintrag löschen?"]')).toBeTruthy();
    expect(await api.list('tag_abschnitte')).toHaveLength(1);
    await click(document.querySelector('.bestaetigung button.gefahr')); await settle();
    expect(await api.list('tag_abschnitte')).toHaveLength(0);
  });
  it('Anwesenheit bearbeiten und entfernen', async () => {
    const api = apiMit({ tage: [{ id: 't1', datum: '2027-03-17' }], anwesenheit: [{ id: 'w1', tag_id: 't1', firma_id: 'f1', stunden: 6 }] });
    const [anwesend] = await api.list('anwesenheit');
    const { el } = await oeffne(api, { anwesend });
    expect(el.querySelector('select[name=wer]').value).toBe('firma:f1');
    await click(byText(el, 'button', 'Entfernen'));
    await click(document.querySelector('.bestaetigung button.gefahr')); await settle();
    expect(await api.list('anwesenheit')).toHaveLength(0);
  });
  it('neue Anwesenheit für Anwesende ohne Stunden lässt Stunden und Gewerk stehen', async () => {
    const api = apiMit({ tage: [{ id: 't1', datum: '2027-03-17' }], anwesenheit: [{ id: 'w1', tag_id: 't1', person_id: 'pa', stunden: 8, gewerk_id: 'g1' }] });
    const { el } = await oeffne(api);
    await click(el.querySelector('[data-art="anwesenheit"]'));
    await waehle(el, 'select[name=wer]', 'person:pa');
    await click(byText(el, 'button', 'Speichern')); await settle();
    const z = await api.list('anwesenheit');
    expect(z).toHaveLength(1);
    expect(z[0]).toMatchObject({ stunden: 8, gewerk_id: 'g1' });
  });
  it('Bearbeiten auf eine schon anwesende Person legt keine zweite Zeile an', async () => {
    const api = apiMit({ tage: [{ id: 't1', datum: '2027-03-17' }], anwesenheit: [
      { id: 'w1', tag_id: 't1', person_id: 'pa', stunden: 8 }, { id: 'w2', tag_id: 't1', person_id: 'pb', stunden: 4 }] });
    const anwesend = (await api.list('anwesenheit')).find((a) => a.person_id === 'pb');
    const { el, p } = await oeffne(api, { anwesend });
    await waehle(el, 'select[name=wer]', 'person:pa');
    await click(byText(el, 'button', 'Speichern')); await settle();
    expect(el.textContent).toContain('schon eingetragen');
    expect((await api.list('anwesenheit')).filter((a) => a.person_id === 'pa')).toHaveLength(1);
    expect(p.onClose).not.toHaveBeenCalled();
  });
  it('Lösch-Rückfrage liegt außerhalb des Blatts (sonst falsch platziert auf dem Tablet)', async () => {
    const api = apiMit({ tage: [{ id: 't1', datum: '2027-03-17' }], tag_abschnitte: [{ id: 'a1', tag_id: 't1', typ: 'arbeiten', text: 'x' }] });
    const [eintrag] = await api.list('tag_abschnitte');
    const { el } = await oeffne(api, { eintrag });
    await click(byText(el, 'button', 'Löschen'));
    expect(document.querySelector('.bestaetigung')).toBeTruthy();
    expect(document.querySelector('.blatt .bestaetigung')).toBeNull();
    await click(document.querySelector('.bestaetigung button.gefahr')); await settle();
    expect(await api.list('tag_abschnitte')).toHaveLength(0);
  });
  it('Zurück-Taste schließt nur das Pop-up', async () => {
    const { p } = await oeffne(apiMit());
    history.back();
    await vi.waitFor(() => expect(p.onClose).toHaveBeenCalled());
    expect(location.hash).toBe('#/tagebuch?datum=2027-03-17');
  });
});
