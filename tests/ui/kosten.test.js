// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, click, type, byText } from './helpers.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';
import { demoSeed } from '../../bautagebuch/js/data/demo.js';
import { KostenView } from '../../bautagebuch/js/ui/Kosten.js';
import { zahlLesen } from '../../bautagebuch/js/ui/KostenFormulare.js';

globalThis.confirm = () => true;
const warte = async () => { for (let i = 0; i < 5; i++) await flush(); };
beforeEach(() => { localStorage.clear(); document.body.innerHTML = ''; });

async function zeige(api) {
  const el = mount(html`<${ApiContext.Provider} value=${api}><${KostenView} heute="2026-12-01" /><//>`);
  await warte();
  return el;
}

describe('Kosten', () => {
  it('zeigt Kennzahlen, Töpfe, Hinweise und Gewerke', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    expect(el.querySelector('.k-kachel b').textContent).toContain('300.000');
    expect(el.querySelectorAll('[data-topf]').length).toBe(3);
    expect(el.querySelector('.k-hinweise').textContent).toContain('Skonto');
    expect(el.querySelector('[data-gewerk]')).toBeTruthy();
    expect(el.querySelector('.k-linie svg path')).toBeTruthy();
  });

  it('Was-wäre-wenn verschiebt Budget erst nach „übernehmen“', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('[data-sim]'));
    const panel = el.querySelector('[data-simpanel]');
    const sel = (n, v) => { const s = panel.querySelector(`select[name="${n}"]`); s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); };
    sel('von', 'k10'); await flush(); sel('nach', 'k2'); await flush();
    await type(panel.querySelector('input[name="betrag"]'), '5.000');
    await click(byText(panel, 'button', 'Verschieben'));
    expect(el.querySelector('[data-simpanel] .k-schritte').textContent).toContain('5.000');
    expect((await api.list('kosten_gewerke')).find((g) => g.id === 'k10').budget_wir).toBe(25000);
    await click(el.querySelector('[data-uebernehmen]'));
    await warte();
    const g = await api.list('kosten_gewerke');
    expect(g.find((x) => x.id === 'k10').budget_wir).toBe(20000);
    expect(g.find((x) => x.id === 'k2').budget_wir).toBe(25000);
  });

  it('Leser sieht keine Eingaben', async () => {
    const seed = demoSeed(); seed.erlaubte_nutzer = [{ email: 'demo@example.org', kosten: 'lesen' }];
    const el = await zeige(createMemoryApi({ seed }));
    expect(el.textContent).toContain('nur lesen');
    expect(el.querySelector('[data-spartipps]')).toBeNull();
    await click(el.querySelector('[data-tab="belege"]'));
    expect(el.querySelector('[data-neu]')).toBeNull();
  });

  it('Beleg anlegen und prüfen', async () => {
    const api = createMemoryApi({ seed: demoSeed() });
    const el = await zeige(api);
    await click(el.querySelector('[data-tab="belege"]'));
    expect(el.querySelector('[data-tab="belege"] .badge').textContent).toBe('2');
    await click(el.querySelector('[data-neu]'));
    const f = el.querySelector('.k-formular');
    await type(f.querySelector('input[name="firma"]'), 'Baumarkt');
    await type(f.querySelector('input[name="betrag"]'), '49,90');
    f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await warte();
    const b = (await api.list('kosten_belege')).find((x) => x.firma === 'Baumarkt');
    expect(b.betrag).toBe(49.9);
    expect(b.partei).toBe('gemeinsam');
    await click(el.querySelector('[data-filter="ungeprueft"]'));
    await click(el.querySelector('.k-eintrag'));
    await click(el.querySelector('[data-pruefen]'));
    expect((await api.list('kosten_belege')).filter((x) => !x.geprueft).length).toBe(0);
  });

  it('Spartipps erstellen und probeweise einsetzen', async () => {
    const el = await zeige(createMemoryApi({ seed: demoSeed() }));
    await click(el.querySelector('[data-spartipps]'));
    await warte();
    expect(el.querySelector('.k-tipps ol').textContent).toContain('Küche');
    await click(byText(el.querySelector('.k-tipps'), 'button', 'probeweise'));
    expect(el.querySelector('[data-simpanel]').textContent).toContain('Spartipp');
  });

  it('Zahlen lesen', () => {
    expect(zahlLesen('1.234,56')).toBe(1234.56);
    expect(zahlLesen('1234.5')).toBe(1234.5);
    expect(zahlLesen('5.000')).toBe(5000);
    expect(zahlLesen('1.250.000')).toBe(1250000);
    expect(zahlLesen('0.250')).toBe(0.25);
    expect(zahlLesen('')).toBeNull();
    expect(zahlLesen('abc')).toBeNaN();
  });
});
