// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, click } from './helpers.js';
import { FotoAnsicht } from '../../bautagebuch/js/ui/FotoAnsicht.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const gewerke = [{ id: 'g1', bereich: 'Technik', name: 'Elektro' }, { id: 'gn', bereich: 'Erwerb', name: 'Notar' }];
beforeEach(() => { document.body.innerHTML = ''; });

describe('Gewerk-Auswahl am Foto', () => {
  async function oeffne(gewerk_id) {
    const api = createMemoryApi({ seed: { fotos: [{ id: 'f1', sha256: '1', tag: '2027-03-17', gewerk_id }] } });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${FotoAnsicht} foto=${(await api.list('fotos'))[0]} gewerke=${gewerke} phasen=${[]} onClose=${() => {}} /><//>`);
    await settle();
    await click([...el.querySelectorAll('button')].find((b) => /ändern|Gewerk/.test(b.textContent)));
    return el;
  }
  it('zeigt kein Erwerb-Gewerk', async () => {
    const el = await oeffne(null);
    const namen = [...el.querySelectorAll('.gewerke button[data-id]')].map((b) => b.textContent.trim());
    expect(namen).toEqual(['Elektro']);
  });
  it('zeigt den Namen eines bereits zugeordneten Nebenkosten-Gewerks weiter an', async () => {
    const el = await oeffne('gn');
    expect(el.textContent).toContain('Notar');
  });
});
