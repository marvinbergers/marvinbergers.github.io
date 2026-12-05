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
