// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { beobachteUpdates, aktiviere, meldeWartend } from '../../bautagebuch/js/lib/update.js';

globalThis.__BT_TEST__ = true;
const { Shell } = await import('../../bautagebuch/js/main.js');

class Ereignisse { constructor() { this.h = {}; } addEventListener(n, f) { (this.h[n] ??= []).push(f); } emit(n) { (this.h[n] ?? []).forEach((f) => f()); } }
const worker = (state = 'installing') => Object.assign(new Ereignisse(), { state, postMessage: vi.fn() });
const registrierung = (felder = {}) => Object.assign(new Ereignisse(), { waiting: null, installing: null }, felder);

beforeEach(() => { meldeWartend(null); document.body.innerHTML = ''; });

describe('Neue Version erkennen', () => {
  it('wartender Worker beim Start wird gemeldet', () => {
    const w = worker('installed');
    const onWartet = vi.fn();
    beobachteUpdates(registrierung({ waiting: w }), onWartet, { controller: {} });
    expect(onWartet).toHaveBeenCalledWith(w);
  });

  it('erste Installation ohne Controller wird nicht gemeldet', () => {
    const reg = registrierung();
    const onWartet = vi.fn();
    beobachteUpdates(reg, onWartet, { controller: null });
    const w = worker(); reg.installing = w; reg.emit('updatefound');
    w.state = 'installed'; w.emit('statechange');
    expect(onWartet).not.toHaveBeenCalled();
  });

  it('updatefound → installed wird gemeldet', () => {
    const reg = registrierung();
    const onWartet = vi.fn();
    beobachteUpdates(reg, onWartet, { controller: {} });
    const w = worker(); reg.installing = w; reg.emit('updatefound');
    expect(onWartet).not.toHaveBeenCalled();
    w.state = 'installed'; w.emit('statechange');
    expect(onWartet).toHaveBeenCalledWith(w);
  });

  it('Tippen schickt {typ:"aktivieren"} und lädt nach controllerchange genau einmal neu', () => {
    const w = worker('installed');
    const container = new Ereignisse();
    const neuLaden = vi.fn();
    aktiviere(w, { container, neuLaden });
    expect(w.postMessage).toHaveBeenCalledWith({ typ: 'aktivieren' });
    expect(neuLaden).not.toHaveBeenCalled();
    container.emit('controllerchange'); container.emit('controllerchange');
    expect(neuLaden).toHaveBeenCalledTimes(1);
  });
});

describe('Hinweis in der App', () => {
  const zeige = async () => {
    const el = mount(html`<${ApiContext.Provider} value=${createMemoryApi()}><${Shell} /><//>`);
    for (let i = 0; i < 4; i++) await flush();
    return el;
  };

  it('ohne wartenden Worker kein Hinweis', async () => {
    const el = await zeige();
    expect(el.querySelector('.update-hinweis')).toBeNull();
  });

  it('mit wartendem Worker erscheint der Hinweis', async () => {
    const el = await zeige();
    meldeWartend(worker('installed')); await flush();
    const knopf = el.querySelector('.update-hinweis');
    expect(knopf.textContent).toBe('Neue Version – tippen zum Aktualisieren');
  });

  it('Tippen auf den Hinweis aktiviert den Worker', async () => {
    const w = worker('installed');
    const el = await zeige();
    meldeWartend(w); await flush();
    await click(el.querySelector('.update-hinweis'));
    expect(w.postMessage).toHaveBeenCalledWith({ typ: 'aktivieren' });
  });
});
