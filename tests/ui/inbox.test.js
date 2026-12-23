// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
import { Inbox } from '../../bautagebuch/js/ui/Inbox.js';
import { importFiles, assignFotos } from '../../bautagebuch/js/data/inbox.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { openQueue } from '../../bautagebuch/js/lib/queue.js';

async function apiMit(fotos = []) {
  const queue = await openQueue(`inbox-${Math.random()}`);
  const api = createMemoryApi({ queue, seed: {
    etagen: [{ id: 'e1', name: 'EG', sortierung: 1 }],
    raeume: [{ id: 'bad', etage_id: 'e1', name: 'Bad', ecken: [{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 20, y: 0 }, { id: 'c', x: 20, y: 30 }, { id: 'd', x: 0, y: 30 }] }],
    kosten_gewerke: [{ id: 'g1', bereich: 'Technik', name: 'Elektro', sortierung: 1 }, { id: 'gn', bereich: 'Erwerb', name: 'Notar', sortierung: 2 }],
    fotos,
  } });
  api.processImage = async (file) => {
    const text = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsText(file); }); // jsdom-File hat kein text()
    if (text === 'kaputt') throw Object.assign(new Error('Foto konnte nicht gelesen werden'), { name: 'FotoFehler' });
    return { bild: new Blob(['b']), vorschau: new Blob(['v']), breite: 1, hoehe: 1, sha256: `h-${text}`, aufgenommenAm: new Date('2027-03-17T09:00:00Z'), datumGeschaetzt: false };
  };
  api.syncNow = vi.fn();
  return api;
}
const f = (inhalt) => new File([inhalt], `${inhalt}.jpg`, { type: 'image/jpeg' });

beforeEach(() => { document.body.innerHTML = ''; });

describe('importFiles', () => {
  it('erkennt Duplikate – im selben Import und gegenüber Vorhandenem', async () => {
    const api = await apiMit([{ id: 'alt', sha256: 'h-x', tag: '2027-03-01' }]);
    expect(await importFiles(api, [f('a'), f('a'), f('x')])).toEqual({ neu: 1, doppelt: 2, fehler: 0, nichtGespeichert: 0, meldungen: [] });
    expect(await api.queue.count()).toBe(1);
  });
  it('unlesbare Datei: Meldung, Rest wird importiert', async () => {
    const api = await apiMit();
    const r = await importFiles(api, [f('kaputt'), f('b')]);
    expect(r).toMatchObject({ neu: 1, doppelt: 0, fehler: 1 });
    expect(r.meldungen[0]).toContain('kaputt.jpg');
  });
});

describe('assignFotos', () => {
  it('setzt Stelle, Gewerk und Phase für alle', async () => {
    const api = await apiMit([{ id: 'f1', sha256: '1' }, { id: 'f2', sha256: '2' }]);
    await assignFotos(api, ['f1', 'f2'], { stelle_id: 's1', gewerk_id: 'g1', phase_id: 'p4' });
    const alle = await api.list('fotos');
    expect(alle.every((x) => x.stelle_id === 's1' && x.gewerk_id === 'g1' && x.phase_id === 'p4')).toBe(true);
  });
});

describe('Inbox', () => {
  const oeffne = async (fotos) => {
    const api = await apiMit(fotos);
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Inbox} /><//>`);
    for (let i = 0; i < 4; i++) await flush();
    return { api, el };
  };
  const drei = () => [{ id: 'f1', sha256: '1', tag: '2027-03-17' }, { id: 'f2', sha256: '2', tag: '2027-03-17' }, { id: 'f3', sha256: '3', tag: '2027-03-17' }];
  it('Kopf zeigt die Zahl', async () => {
    const { el } = await oeffne(drei().slice(0, 2));
    expect(el.querySelector('.seitenkopf h1').textContent.trim()).toBe('Eingang 2');
  });
  it('ohne Auswahlmodus markiert ein Tipp nicht', async () => {
    const { el } = await oeffne(drei());
    await click(el.querySelector('[data-foto="f1"]'));
    expect(el.querySelector('[data-foto="f1"]').getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector('.eingang-aktionen')).toBeNull();
  });
  it('Fertig beendet den Auswahlmodus und leert die Auswahl', async () => {
    const { el } = await oeffne(drei());
    await click(el.querySelector('button.auswaehlen'));
    await click(el.querySelector('[data-foto="f1"]'));
    expect(el.querySelector('[data-foto="f1"]').getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('button.auswaehlen').textContent.trim()).toBe('Fertig');
    await click(el.querySelector('button.auswaehlen'));
    expect(el.querySelector('button.auswaehlen').textContent.trim()).toBe('Auswählen');
    expect(el.querySelector('[data-foto="f1"]').getAttribute('aria-pressed')).toBe('false');
    expect(el.querySelector('.eingang-aktionen')).toBeNull();
  });
  it('Tipp öffnet das Foto groß, Einsortieren startet die Wandwahl', async () => {
    const { el } = await oeffne(drei());
    await click(el.querySelector('[data-foto="f1"]'));
    expect(el.querySelector('.vollbild')).toBeTruthy();
    await click(byText(el, '.vollbild button', 'Einsortieren'));
    for (let i = 0; i < 3; i++) await flush();
    expect(el.querySelector('.vollbild')).toBeNull();
    expect(el.querySelector('.plan-inhalt')).toBeTruthy();
  });
  it('Löschen ohne Netz: Meldung, Gelöschtes verschwindet, Rest bleibt markiert', async () => {
    const { api, el } = await oeffne(drei());
    const echt = api.softDelete.bind(api);
    let n = 0;
    api.softDelete = vi.fn(async (t, id) => { if (++n > 1) throw new TypeError('Failed to fetch'); return echt(t, id); });
    await click(el.querySelector('button.auswaehlen'));
    await click(el.querySelector('[data-foto="f1"]'));
    await click(el.querySelector('[data-foto="f2"]'));
    await click(el.querySelector('button.papierkorb'));
    await click(document.querySelector('.bestaetigung button.gefahr'));
    for (let i = 0; i < 4; i++) await flush();
    expect(el.querySelector('[role=alert]').textContent).toMatch(/Keine Verbindung/);
    expect([...el.querySelectorAll('[data-foto]')].map((k) => k.dataset.foto)).toEqual(['f2', 'f3']);
    expect(el.querySelector('[data-foto="f2"]').getAttribute('aria-pressed')).toBe('true');
    expect(byText(el, 'button', 'Einsortieren (1)')).toBeTruthy();
  });
  it('Abbrechen nach Einsortieren aus dem Vollbild lässt nichts markiert', async () => {
    const { el } = await oeffne(drei());
    await click(el.querySelector('[data-foto="f1"]'));
    await click(byText(el, '.vollbild button', 'Einsortieren'));
    for (let i = 0; i < 3; i++) await flush();
    await click(byText(el, 'button', 'Abbrechen'));
    for (let i = 0; i < 3; i++) await flush();
    expect(el.querySelectorAll('[aria-pressed="true"][data-foto]').length).toBe(0);
    await click(el.querySelector('button.auswaehlen'));
    await click(el.querySelector('[data-foto="f2"]'));
    expect(byText(el, 'button', 'Einsortieren (1)')).toBeTruthy();
  });
  it('mehrere in den Papierkorb', async () => {
    const { api, el } = await oeffne(drei());
    await click(el.querySelector('button.auswaehlen'));
    await click(el.querySelector('[data-foto="f1"]'));
    await click(el.querySelector('[data-foto="f2"]'));
    await click(el.querySelector('.eingang-aktionen .papierkorb'));
    expect(el.querySelector('[role="alertdialog"]').getAttribute('aria-label')).toBe('2 Fotos in den Papierkorb?');
    await click(el.querySelector('.bestaetigung button.gefahr'));
    for (let i = 0; i < 4; i++) await flush();
    expect((await api.list('fotos')).map((x) => x.id)).toEqual(['f3']);
    expect(await api.listDeleted('fotos')).toHaveLength(2);
    expect(el.querySelectorAll('[data-foto]')).toHaveLength(1);
  });
  it('zeigt nur nicht einsortierte Fotos und sortiert mehrere auf einmal ein', async () => {
    const api = await apiMit([
      { id: 'f1', sha256: '1', tag: '2027-03-17' },
      { id: 'f2', sha256: '2', tag: '2027-03-17' },
      { id: 'f3', sha256: '3', tag: '2027-03-17', stelle_id: 'irgendeine' }, // an einer Wand → einsortiert, auch ohne Gewerk/Phase
    ]);
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Inbox} /><//>`);
    for (let i = 0; i < 4; i++) await flush();
    expect(el.querySelectorAll('[data-foto]')).toHaveLength(2);
    await click(el.querySelector('button.auswaehlen'));
    await click(el.querySelector('[data-foto="f1"]'));
    await click(el.querySelector('[data-foto="f2"]'));
    await click(byText(el, 'button', 'Einsortieren (2)'));
    for (let i = 0; i < 3; i++) await flush();
    const f = el.querySelector('.plan-inhalt');
    f.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000 });
    f.dispatchEvent(new MouseEvent('click', { clientX: 100, clientY: 100, bubbles: true }));
    for (let i = 0; i < 4; i++) await flush();
    await click(el.querySelector('[data-wand="wand:d"]'));
    for (let i = 0; i < 3; i++) await flush();
    await click(byText(el, '.picker button', 'Elektro'));
    await click(byText(el, '.picker button', 'Speichern'));
    for (let i = 0; i < 4; i++) await flush();
    expect(el.querySelectorAll('[data-foto]')).toHaveLength(0);
    const wand = (await api.list('stellen'))[0];
    expect(wand).toMatchObject({ raum_id: 'bad', seite: 'wand', kante: 'd' });
    expect((await api.list('fotos', { stelle_id: wand.id })).map((x) => x.gewerk_id)).toEqual(['g1', 'g1']);
  });

  it('übernimmt beim Öffnen geteilte Dateien', async () => {
    const api = await apiMit();
    await api.queue.addShared([f('geteilt')]);
    mount(html`<${ApiContext.Provider} value=${api}><${Inbox} /><//>`);
    for (let i = 0; i < 6; i++) await flush();
    expect(await api.queue.count()).toBe(1); // importiert und in der Warteschlange
    expect(api.syncNow).toHaveBeenCalled();
    expect(await api.queue.takeShared()).toHaveLength(0);
  });
});
