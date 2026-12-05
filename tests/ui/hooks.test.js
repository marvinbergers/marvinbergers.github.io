// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { useLoad, useZurueck } from '../../bautagebuch/js/ui/hooks.js';

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const offen = () => { let auf, ab; const p = new Promise((r, j) => { auf = r; ab = j; }); return { p, auf, ab }; };
beforeEach(() => { document.body.innerHTML = ''; });

/** API mit steuerbarem Netz und Speicher. */
function steuerbar() {
  const netz = []; const speicher = [];
  const api = {
    list: vi.fn(() => { const o = offen(); netz.push(o); return o.p; }),
    gespeichert: () => ({ list: vi.fn(() => { const o = offen(); speicher.push(o); return o.p; }) }),
  };
  return { api, netz, speicher };
}

function Liste({ log }) {
  const d = useLoad((a) => a.list('x'));
  log.push(d.loading ? 'lädt' : d.error ? `fehler` : (d.data ?? []).join(','));
  return html`<p>${d.loading ? 'lädt' : d.error ? 'fehler' : (d.data ?? []).join(',')}</p><button onClick=${d.reload}>neu</button>`;
}
const zeige = (api, log = []) => ({ el: mount(html`<${ApiContext.Provider} value=${api}><${Liste} log=${log} /><//>`), log });

describe('useLoad: erst Speicher, dann Netz', () => {
  it('zeigt erst Speicher, dann Netz, ohne loading dazwischen', async () => {
    const { api, netz, speicher } = steuerbar();
    const { el, log } = zeige(api); await settle();
    speicher[0].auf(['alt']); await settle();
    expect(el.querySelector('p').textContent).toBe('alt');
    netz[0].auf(['neu']); await settle();
    expect(el.querySelector('p').textContent).toBe('neu');
    expect(log.slice(log.indexOf('alt'))).not.toContain('lädt');
  });

  it('Speicher kommt nach Netz – wird verworfen', async () => {
    const { api, netz, speicher } = steuerbar();
    const { el } = zeige(api); await settle();
    netz[0].auf(['neu']); await settle();
    speicher[0].auf(['alt']); await settle();
    expect(el.querySelector('p').textContent).toBe('neu');
  });

  it('reload lädt ohne Speicher-Durchgang', async () => {
    const basis = createMemoryApi({ seed: { x: [] } });
    let speicherAufrufe = 0;
    const api = { ...basis, gespeichert: () => ({ list: async () => { speicherAufrufe++; return [{ id: 'alt' }]; } }) };
    function Zeilen() {
      const d = useLoad((a) => a.list('x'));
      return html`<p>${(d.data ?? []).map((r) => r.id).join(',')}</p><button onClick=${d.reload}>neu</button>`;
    }
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Zeilen} /><//>`); await settle();
    expect(speicherAufrufe).toBe(1);
    await basis.insert('x', { id: 'frisch' });
    el.querySelector('button').click(); await settle();
    expect(speicherAufrufe).toBe(1);
    expect(el.querySelector('p').textContent).toContain('frisch');
  });

  it('Netzfehler bei vorhandenem Speicher → Daten bleiben, kein Fehler', async () => {
    const { api, netz, speicher } = steuerbar();
    const { el } = zeige(api); await settle();
    speicher[0].auf(['alt']); await settle();
    netz[0].ab(new TypeError('Failed to fetch')); await settle();
    expect(el.querySelector('p').textContent).toBe('alt');
  });

  it('API ohne gespeichert() (Memory-API) → wie bisher', async () => {
    const api = createMemoryApi({ seed: { x: [{ id: 'a' }] } });
    function Zeilen() { const d = useLoad((a) => a.list('x')); return html`<p>${d.loading ? 'lädt' : d.data.length}</p>`; }
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Zeilen} /><//>`); await settle();
    expect(el.querySelector('p').textContent).toBe('1');
  });
});

describe('useUrls', () => {
  it('ruft api.urls einmal für alle Schlüssel', async () => {
    const { useUrls } = await import('../../bautagebuch/js/ui/hooks.js');
    const api = { url: vi.fn(async (k) => `u:${k}`), urls: vi.fn(async (ks) => Object.fromEntries(ks.map((k) => [k, `u:${k}`]))) };
    function Bilder() { const u = useUrls(api, ['a', 'b', null, 'c']); return html`<p>${Object.values(u).join(',')}</p>`; }
    const el = mount(html`<${Bilder} />`); await settle();
    expect(api.urls).toHaveBeenCalledTimes(1);
    expect(api.urls).toHaveBeenCalledWith(['a', 'b', 'c']);
    expect(api.url).not.toHaveBeenCalled();
    expect(el.querySelector('p').textContent).toBe('u:a,u:b,u:c');
  });
  it('ohne api.urls einzeln wie bisher', async () => {
    const { useUrls } = await import('../../bautagebuch/js/ui/hooks.js');
    const api = { url: vi.fn(async (k) => `u:${k}`) };
    function Bilder() { const u = useUrls(api, ['a', 'b']); return html`<p>${Object.values(u).join(',')}</p>`; }
    const el = mount(html`<${Bilder} />`); await settle();
    expect(el.querySelector('p').textContent).toBe('u:a,u:b');
  });
});

describe('useZurueck', () => {
  function Ebene({ aktiv = true, schliessen, zuRef = {} }) { zuRef.current = useZurueck(aktiv, schliessen); return null; }
  it('Zurück-Taste schließt die Ebene', async () => {
    const schliessen = vi.fn();
    const vorher = history.length;
    mount(html`<${Ebene} schliessen=${schliessen} />`);
    await flush();
    expect(history.length).toBe(vorher + 1);
    history.back();
    await vi.waitFor(() => expect(schliessen).toHaveBeenCalledTimes(1));
  });
  it('verschachtelt schließt erst die innere Ebene', async () => {
    const aussen = vi.fn(); const innen = vi.fn();
    mount(html`<${Ebene} schliessen=${aussen} />`);
    await flush();
    mount(html`<${Ebene} schliessen=${innen} />`);
    await flush();
    history.back();
    await vi.waitFor(() => expect(innen).toHaveBeenCalledTimes(1));
    expect(aussen).not.toHaveBeenCalled();
    history.back();
    await vi.waitFor(() => expect(aussen).toHaveBeenCalledTimes(1));
  });
  it('drei Ebenen: Zurück schließt nur die innerste', async () => {
    const a = vi.fn(); const b = vi.fn(); const c = vi.fn();
    for (const f of [a, b, c]) { mount(html`<${Ebene} schliessen=${f} />`); await flush(); }
    history.back();
    await vi.waitFor(() => expect(c).toHaveBeenCalledTimes(1));
    await flush();
    expect(a).not.toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });
  it('Schließen per Knopf hinterlässt keinen Verlaufseintrag', async () => {
    const schliessen = vi.fn(); const zuRef = {};
    const vorher = history.state?.ebene; // frühere Tests lassen Ebenen offen
    mount(html`<${Ebene} schliessen=${schliessen} zuRef=${zuRef} />`);
    await flush();
    expect(history.state?.ebene).not.toBe(vorher);
    zuRef.current();
    await vi.waitFor(() => expect(schliessen).toHaveBeenCalledTimes(1));
    expect(history.state?.ebene).toBe(vorher);
  });
  it('Ebenen-IDs sind auch nach einem Neuladen eindeutig (nicht nur hochgezählt)', async () => {
    mount(html`<${Ebene} schliessen=${vi.fn()} />`);
    await flush();
    const a = history.state.ebene;
    mount(html`<${Ebene} schliessen=${vi.fn()} />`);
    await flush();
    const b = history.state.ebene;
    expect(a).not.toBe(b);
    expect(a).not.toMatch(/^e\d+$/); // ein reiner Zähler fängt nach dem Neuladen wieder bei e1 an
  });
});
