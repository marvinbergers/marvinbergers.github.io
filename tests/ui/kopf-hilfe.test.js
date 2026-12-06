// @vitest-environment jsdom
// Jede Seite hat rechts oben das „?“ (Hilfe) mit dem passenden Bereich.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { demoSeed } from '../../bautagebuch/js/data/demo.js';
import { GrundrissView } from '../../bautagebuch/js/ui/GrundrissView.js';
import { Diary } from '../../bautagebuch/js/ui/Diary.js';
import { Inbox } from '../../bautagebuch/js/ui/Inbox.js';
import { KostenView } from '../../bautagebuch/js/ui/Kosten.js';
import { Setup } from '../../bautagebuch/js/ui/Setup.js';
import { Trash } from '../../bautagebuch/js/ui/Trash.js';
import { openQueue } from '../../bautagebuch/js/lib/queue.js';

const settle = async () => { for (let i = 0; i < 8; i++) await flush(); };
beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); sessionStorage.clear(); });
async function zeige(View, hash, props = {}) {
  location.hash = hash;
  const el = mount(html`<${ApiContext.Provider} value=${createMemoryApi({ queue: await openQueue(`kopf-${Math.random()}`), seed: demoSeed() })}><${View} ...${props} /><//>`);
  await settle();
  return el;
}
const hilfe = (el) => el.querySelector('a.hilfe-knopf')?.getAttribute('href');

describe('„?“ auf jeder Seite', () => {
  it('Grundriss', async () => { expect(hilfe(await zeige(GrundrissView, '#/grundriss'))).toBe('#/hilfe?bereich=grundriss'); });
  it('Tagebuch', async () => { expect(hilfe(await zeige(Diary, '#/tagebuch', { heute: '2026-12-01' }))).toBe('#/hilfe?bereich=tagebuch'); });
  it('Eingang', async () => { expect(hilfe(await zeige(Inbox, '#/eingang'))).toBe('#/hilfe?bereich=eingang'); });
  it('Kosten-Übersicht', async () => { expect(hilfe(await zeige(KostenView, '#/kosten', { heute: '2026-12-01' }))).toBe('#/hilfe?bereich=kosten'); });
  it('Kosten-Unterseite', async () => { expect(hilfe(await zeige(KostenView, '#/kosten?seite=belege', { heute: '2026-12-01' }))).toBe('#/hilfe?bereich=kosten'); });
  it('Einstellungen und Unterseite', async () => {
    expect(hilfe(await zeige(Setup, '#/einrichtung'))).toBe('#/hilfe?bereich=einstellungen');
    document.body.innerHTML = '';
    expect(hilfe(await zeige(Setup, '#/einrichtung?seite=phasen'))).toBe('#/hilfe?bereich=einstellungen');
  });
  it('Papierkorb', async () => { expect(hilfe(await zeige(Trash, '#/papierkorb'))).toBe('#/hilfe?bereich=einstellungen'); });
});

describe('Eingang-Kopf passt in eine Zeile', () => {
  it('„Importieren“ ist eine Symbol-Pille mit Beschriftung für Screenreader', async () => {
    const el = await zeige(Inbox, '#/eingang');
    const k = el.querySelector('button.importieren');
    expect(k.getAttribute('aria-label')).toBe('Importieren');
    expect(k.querySelector('svg')).not.toBeNull();
    expect(k.textContent.trim()).toBe('');
  });
});
