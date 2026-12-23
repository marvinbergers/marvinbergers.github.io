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

describe('Blatt über Blatt: immer nur eines sichtbar', () => {
  const zwei = (onOben = () => {}, onUnten = () => {}, oben = true) => html`<div>
    <${Blatt} titel="Holzbau" onClose=${onUnten}><p class="unten">U</p><//>
    ${oben && html`<${Blatt} titel="Gewerk bearbeiten" onClose=${onOben}><p class="oben">O</p><//>`}
  </div>`;
  it('das untere wird ausgeblendet, das obere führt mit einem Pfeil zurück zu „Holzbau“', async () => {
    const onOben = vi.fn();
    const el = mount(zwei(onOben));
    await flush();
    const [unten, oben] = el.querySelectorAll('.blatt');
    expect(unten.classList.contains('verdeckt')).toBe(true);
    expect(oben.classList.contains('verdeckt')).toBe(false);
    expect(unten.querySelector('.blatt-zurueck')).toBeNull();
    expect(oben.querySelector('.blatt-zurueck').getAttribute('aria-label')).toBe('Zurück zu Holzbau');
    expect(oben.querySelector('.schliessen')).toBeNull();
    await click(oben.querySelector('.blatt-zurueck'));
    await vi.waitFor(() => expect(onOben).toHaveBeenCalledTimes(1));
  });
  it('schließt das obere, ist das untere wieder sichtbar', async () => {
    const el = document.createElement('div'); document.body.appendChild(el);
    const { render } = await import('../../bautagebuch/js/vendor/preact.js');
    render(zwei(), el); await flush();
    render(zwei(undefined, undefined, false), el); await flush();
    const bl = el.querySelectorAll('.blatt');
    expect(bl.length).toBe(1);
    expect(bl[0].classList.contains('verdeckt')).toBe(false);
  });
  it('Escape schließt nur das oberste', async () => {
    const onOben = vi.fn(); const onUnten = vi.fn();
    mount(zwei(onOben, onUnten));
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(onOben).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(onUnten).not.toHaveBeenCalled();
  });
});

describe('Blatt: Hauptseite scrollt nicht mit', () => {
  it('sperrt die Seite, solange ein Blatt offen ist, und stellt die Position wieder her', async () => {
    const { render } = await import('../../bautagebuch/js/vendor/preact.js');
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'scrollY', { value: 420, configurable: true });
    const el = document.createElement('div'); document.body.appendChild(el);
    render(html`<${Blatt} titel="X" onClose=${() => {}}><p>Y</p><//>`, el); await flush();
    expect(document.documentElement.classList.contains('blatt-offen')).toBe(true);
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe('-420px');
    render(null, el); await flush();
    expect(document.documentElement.classList.contains('blatt-offen')).toBe(false);
    expect(document.body.style.position).toBe('');
    expect(window.scrollTo).toHaveBeenCalledWith(0, 420);
  });
});

describe('Hauptaktion im Kopf', () => {
  it('rechts bekommt (zu) und steht im Kopf neben dem Titel', async () => {
    const onClose = vi.fn();
    const el = mount(html`<${Blatt} titel="Neu" onClose=${onClose} rechts=${(zu) => html`<button class="primaer" onClick=${zu}>Speichern</button>`}><p>x</p><//>`);
    await flush();
    await click(el.querySelector('.blatt-kopf .blatt-rechts button.primaer'));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
  });
});
