// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';
import { html } from '../../bautagebuch/js/vendor/htm.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { demoSeed } from '../../bautagebuch/js/data/demo.js';
import { KostenView } from '../../bautagebuch/js/ui/Kosten.js';
import { mount, flush } from './helpers.js';

describe('OneDrive-Hinweis', () => {
  it('zeigt eine nicht erkannte Datei und lässt sie abhaken', async () => {
    location.hash = '#/kosten?seite=hinweise';
    const api = createMemoryApi({ seed: demoSeed() });
    let offen = [{ id: 'z1', name: 'RE Test.pdf', fehler: 'nicht erkannt' }];
    api.onedriveStand = async () => ({ verbunden: true, letzter_lauf: new Date().toISOString(), offen });
    api.onedriveErledigt = vi.fn(async () => { offen = []; });
    const el = await mount(html`<${ApiContext.Provider} value=${api}><${KostenView} heute="2026-12-01" /><//>`);
    for (let i = 0; i < 6; i++) await flush();
    expect(el.textContent).toContain('RE Test.pdf');
    el.querySelector('[data-onedrive=z1]').click(); for (let i = 0; i < 6; i++) await flush();
    expect(api.onedriveErledigt).toHaveBeenCalledWith('z1'); expect(el.textContent).not.toContain('RE Test.pdf');
  });
});
