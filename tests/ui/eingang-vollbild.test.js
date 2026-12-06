// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
import { render } from '../../bautagebuch/js/vendor/preact.js';
import { EingangVollbild } from '../../bautagebuch/js/ui/EingangVollbild.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { openQueue } from '../../bautagebuch/js/lib/queue.js';

const drei = () => [
  { id: 'a', tag: '2027-03-15', key_bild: 'ka', key_vorschau: 'va' },
  { id: 'b', tag: '2027-03-16', aufgenommen_am: '2027-03-16T08:05:00Z', key_bild: 'kb', key_vorschau: 'vb' },
  { id: 'c', tag: '2027-03-17', key_bild: 'kc', key_vorschau: 'vc' },
];
let api;
beforeEach(async () => {
  document.body.innerHTML = '';
  api = createMemoryApi({ queue: await openQueue(`vb-${Math.random()}`) });
});
const zeige = (el, props) => render(html`<${ApiContext.Provider} value=${api}><${EingangVollbild} ...${props} /><//>`, el);
async function oeffne(props) {
  const el = document.createElement('div'); document.body.appendChild(el);
  zeige(el, props); await flush();
  return el;
}
const wische = async (el, von, bis) => {
  const img = el.querySelector('img.vollbild-bild');
  img.dispatchEvent(new MouseEvent('pointerdown', { clientX: von, clientY: 100, bubbles: true }));
  img.dispatchEvent(new MouseEvent('pointerup', { clientX: bis, clientY: 100, bubbles: true }));
  await flush();
};
const zaehler = (el) => el.querySelector('.zaehler').textContent.trim();

describe('EingangVollbild', () => {
  it('zeigt Zähler und Zeit, wischen blättert', async () => {
    const el = await oeffne({ fotos: drei(), startId: 'b', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn() });
    expect(el.querySelector('.vollbild[role=dialog]')).toBeTruthy();
    expect(zaehler(el)).toBe('2 / 3');
    expect(el.querySelector('.zeit').textContent).toBe('16.03. 09:05');
    expect(el.querySelector('.wischhinweis')).toBeTruthy();
    await wische(el, 300, 200);
    expect(zaehler(el)).toBe('3 / 3');
    expect(el.querySelector('.zeit').textContent).toBe('17.03.');
    await wische(el, 300, 200);
    expect(zaehler(el)).toBe('3 / 3');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); await flush();
    expect(zaehler(el)).toBe('2 / 3');
  });
  it('Bild lässt sich nicht ziehen (sonst bricht der Browser das Wischen ab)', async () => {
    const el = await oeffne({ fotos: drei(), startId: 'a', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn() });
    const img = el.querySelector('img.vollbild-bild');
    expect(img.draggable).toBe(false);
    const e = new Event('dragstart', { bubbles: true, cancelable: true });
    img.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });
  it('Löschen aus der Mitte zeigt das nächste Foto', async () => {
    const fotos = drei();
    const props = { fotos, startId: 'b', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn(async () => {}) };
    const el = await oeffne(props);
    await click(byText(el, 'button', 'In den Papierkorb'));
    expect(document.querySelector('.bestaetigung[aria-label="Foto in den Papierkorb?"]')).toBeTruthy();
    await click(document.querySelector('.bestaetigung button.gefahr'));
    expect(props.onLoeschen).toHaveBeenCalledWith(fotos[1]);
    zeige(el, { ...props, fotos: [fotos[0], fotos[2]] }); await flush();
    expect(zaehler(el)).toBe('2 / 2');
    expect(el.querySelector('.zeit').textContent).toBe('17.03.');
    expect(document.querySelector('.bestaetigung')).toBeNull();
  });
  it('Löschen ohne Netz: Meldung, Foto bleibt', async () => {
    const props = { fotos: drei(), startId: 'b', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn(async () => { throw new TypeError('Failed to fetch'); }) };
    const el = await oeffne(props);
    await click(byText(el, 'button', 'In den Papierkorb'));
    await click(document.querySelector('.bestaetigung button.gefahr'));
    await flush();
    expect(el.querySelector('.vollbild [role=alert]').textContent).toMatch(/Keine Verbindung/);
    expect(zaehler(el)).toBe('2 / 3');
    expect(props.onClose).not.toHaveBeenCalled();
  });
  it('Löschen des einzigen Fotos schließt', async () => {
    const props = { fotos: [drei()[0]], startId: 'a', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn(async () => {}) };
    const el = await oeffne(props);
    expect(el.querySelector('.wischhinweis')).toBeNull();
    await click(byText(el, 'button', 'In den Papierkorb'));
    await click(document.querySelector('.bestaetigung button.gefahr'));
    await vi.waitFor(() => expect(props.onClose).toHaveBeenCalled());
  });
  it('Einsortieren gibt das gezeigte Foto weiter', async () => {
    const fotos = drei();
    const props = { fotos, startId: 'a', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn() };
    const el = await oeffne(props);
    await click(byText(el, 'button', 'Einsortieren'));
    expect(props.onEinsortieren).toHaveBeenCalledWith(fotos[0]);
  });
  it('Zurück-Taste schließt nur das Vollbild', async () => {
    location.hash = '#/eingang';
    const props = { fotos: drei(), startId: 'a', onClose: vi.fn(), onEinsortieren: vi.fn(), onLoeschen: vi.fn() };
    await oeffne(props);
    history.back();
    await vi.waitFor(() => expect(props.onClose).toHaveBeenCalled());
    expect(location.hash).toBe('#/eingang');
  });
});
