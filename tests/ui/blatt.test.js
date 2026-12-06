// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, click, flush } from './helpers.js';
import { Blatt } from '../../bautagebuch/js/ui/Blatt.js';

beforeEach(() => { document.body.innerHTML = ''; });

describe('Blatt von unten', () => {
  it('✕ und Hintergrund schließen, Inhalt nicht', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="Bad – Nordwand" untertitel="6 Fotos" onClose=${onClose}><p class="inhalt">Fotos</p><//>`);
    await flush();
    expect(el.querySelector('.blatt[role="dialog"]').getAttribute('aria-label')).toBe('Bad – Nordwand');
    expect(el.querySelector('.blatt .inhalt')).not.toBeNull();
    await click(el.querySelector('.blatt'));
    await new Promise((r) => setTimeout(r, 30));
    expect(onClose).not.toHaveBeenCalled();
    await click(el.querySelector('.blatt button[aria-label="Schließen"]'));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
  it('Tipp auf den Hintergrund schließt', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="X" onClose=${onClose}><p>Y</p><//>`);
    await flush();
    await click(el.querySelector('.blatt-hintergrund'));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});

const zeiger = (ziel, typ, y, zeit = 0) => {
  const e = new MouseEvent(typ, { clientX: 100, clientY: y, bubbles: true });
  Object.defineProperty(e, 'pointerId', { value: 1 });
  Object.defineProperty(e, 'timeStamp', { value: zeit });
  ziel.dispatchEvent(e);
};

describe('Blatt: nach unten wischen', () => {
  it('Wischen am Kopf (nicht nur am schmalen Balken) zieht das Blatt mit und schließt es', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="X" onClose=${onClose}><p>Y</p><//>`);
    await flush();
    const zone = el.querySelector('.blatt-zug');
    expect(zone.contains(el.querySelector('.griff'))).toBe(true);
    expect(zone.contains(el.querySelector('.blatt-kopf'))).toBe(true);
    zeiger(el.querySelector('.blatt-kopf b'), 'pointerdown', 100, 0);
    zeiger(zone, 'pointermove', 160, 300);
    expect(el.querySelector('.blatt').style.getPropertyValue('--zug')).toBe('60px');
    zeiger(zone, 'pointermove', 230, 600);
    zeiger(zone, 'pointerup', 230, 620);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
  it('kurzes Ziehen federt zurück und schließt nicht', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="X" onClose=${onClose}><p>Y</p><//>`);
    await flush();
    const zone = el.querySelector('.blatt-zug');
    zeiger(zone, 'pointerdown', 100, 0);
    zeiger(zone, 'pointermove', 130, 400);
    zeiger(zone, 'pointerup', 130, 500);
    await new Promise((r) => setTimeout(r, 30));
    expect(onClose).not.toHaveBeenCalled();
    expect(el.querySelector('.blatt').style.getPropertyValue('--zug')).toBe('');
  });
  it('schneller Wisch schließt auch bei kurzer Strecke', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="X" onClose=${onClose}><p>Y</p><//>`);
    await flush();
    const zone = el.querySelector('.blatt-zug');
    zeiger(zone, 'pointerdown', 100, 0);
    zeiger(zone, 'pointermove', 150, 40);
    zeiger(zone, 'pointerup', 150, 60);
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
  it('nach oben ziehen bewegt nichts; ✕ im Kopf bleibt ein Knopf', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="X" onClose=${onClose}><p>Y</p><//>`);
    await flush();
    const zone = el.querySelector('.blatt-zug');
    zeiger(zone, 'pointerdown', 300, 0);
    zeiger(zone, 'pointermove', 200, 300);
    expect(el.querySelector('.blatt').style.getPropertyValue('--zug')).toBe('0px');
    zeiger(zone, 'pointerup', 200, 400);
    zeiger(el.querySelector('button.schliessen'), 'pointerdown', 100, 0);
    zeiger(zone, 'pointermove', 300, 300);
    expect(el.querySelector('.blatt').style.getPropertyValue('--zug')).toBe('');
  });
});
