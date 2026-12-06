// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { mount, html, flush } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

globalThis.__BT_TEST__ = true;
const { Shell } = await import('../../bautagebuch/js/main.js');

describe('Menü', () => {
  it('zeigt die Zahl der Fotos im Eingang', async () => {
    const api = createMemoryApi({ seed: { fotos: [{ sha256: '1' }, { sha256: '2', stelle_id: 's', gewerk_id: 'g', phase_id: 'p' }] } });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Shell} /><//>`);
    for (let i = 0; i < 4; i++) await flush();
    expect(el.querySelector('a[data-route="eingang"] .badge').textContent).toBe('1');
  });
  it('main trägt die aktive Seite', async () => {
    const api = createMemoryApi({ seed: {} });
    location.hash = '#/grundriss';
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Shell} /><//>`);
    await flush();
    expect(el.querySelector('main.view').getAttribute('data-route')).toBe('grundriss');
  });
  it('Leiste: jeder Eintrag hat Symbol und Beschriftung', async () => {
    const api = createMemoryApi({ seed: {} });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Shell} /><//>`);
    await flush();
    const tabs = [...el.querySelectorAll('nav.tabs a')];
    expect(tabs).toHaveLength(4);
    expect(tabs.map((a) => a.textContent.trim())).toEqual(['Grundriss', 'Tagebuch', 'Eingang', 'Kosten']);
    for (const a of tabs) expect(a.querySelector('svg.symbol')).not.toBeNull();
  });
});

describe('Hilfe-Route', () => {
  it('hilfe ist eine Route; die Shell merkt sich die Seite vor der Hilfe', async () => {
    const { ROUTES } = await import('../../bautagebuch/js/main.js');
    expect(ROUTES).toContain('hilfe');
    sessionStorage.clear();
    const api = createMemoryApi({ seed: {} });
    location.hash = '#/kosten?seite=belege';
    mount(html`<${ApiContext.Provider} value=${api}><${Shell} /><//>`);
    await flush();
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: 'http://x/bautagebuch/#/kosten?seite=belege', newURL: 'http://x/bautagebuch/#/hilfe' }));
    await flush();
    expect(sessionStorage.getItem('bautagebuch-vorher')).toBe('#/kosten?seite=belege');
    window.dispatchEvent(new HashChangeEvent('hashchange', { oldURL: 'http://x/bautagebuch/#/hilfe', newURL: 'http://x/bautagebuch/#/grundriss' }));
    await flush();
    expect(sessionStorage.getItem('bautagebuch-vorher')).toBe('#/kosten?seite=belege');
  });
});
