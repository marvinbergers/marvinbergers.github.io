// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, click, byText, flush } from './helpers.js';
import { Bestaetigung } from '../../bautagebuch/js/ui/Bestaetigung.js';

beforeEach(() => { document.body.innerHTML = ''; });
const setup = () => {
  const cb = { onJa: vi.fn(), onAbbrechen: vi.fn() };
  const el = mount(html`<${Bestaetigung} titel="Foto in den Papierkorb?" text="90 Tage wiederherstellbar." ...${cb} />`);
  return { el, cb };
};

describe('Bestätigung in der Mitte', () => {
  it('Löschen ruft onJa', async () => {
    const { el, cb } = setup();
    expect(el.querySelector('[role="alertdialog"]').textContent).toContain('90 Tage wiederherstellbar.');
    await click(byText(el, 'button', 'Löschen'));
    expect(cb.onJa).toHaveBeenCalledTimes(1);
    expect(cb.onAbbrechen).not.toHaveBeenCalled();
  });
  it('Abbrechen und Tipp auf den Hintergrund rufen nur onAbbrechen', async () => {
    const { el, cb } = setup();
    await click(byText(el, 'button', 'Abbrechen'));
    expect(cb.onAbbrechen).toHaveBeenCalledTimes(1);
    await click(el.querySelector('.bestaetigung-hintergrund'));
    expect(cb.onAbbrechen).toHaveBeenCalledTimes(2);
    await click(el.querySelector('.bestaetigung'));
    expect(cb.onAbbrechen).toHaveBeenCalledTimes(2);
    expect(cb.onJa).not.toHaveBeenCalled();
  });
  it('Escape bricht ab', async () => {
    const { cb } = setup();
    await flush();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(cb.onAbbrechen).toHaveBeenCalledTimes(1);
  });
});
