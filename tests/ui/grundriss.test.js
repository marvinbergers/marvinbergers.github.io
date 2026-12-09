// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
import { GrundrissView } from '../../bautagebuch/js/ui/GrundrissView.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

const settle = async () => { for (let i = 0; i < 8; i++) await flush(); };
beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });
const P = (id, x, y) => ({ id, x, y });
const raeume = [
  { id: 'bad', etage_id: 'e1', name: 'Bad', ecken: [P('a', 0, 0), P('b', 20, 0), P('c', 20, 30), P('d', 0, 30)] },
  { id: 'ku', etage_id: 'e1', name: 'Küche', ecken: [P('a', 50, 0), P('b', 100, 0), P('c', 100, 40), P('d', 50, 40)] },
];
const passpunkte = { plan: [{ x: 0, y: 0 }, { x: 100, y: 0 }], bestand: [{ x: 0, y: 0 }, { x: 100, y: 0 }] };

async function setup({ mitBestand = true } = {}) {
  const etage = { id: 'e1', name: 'EG', plan_key: 'plaene/eg.png', plan_breite: 1000, plan_hoehe: 1000, nord_grad: 0,
    ...(mitBestand ? { bestand_key: 'plaene/alt.png', bestand_passpunkte: passpunkte } : {}) };
  const api = createMemoryApi({ seed: {
    etagen: [etage], raeume,
    stellen: [{ id: 's1', etage_id: 'e1', raum_id: 'bad', seite: 'wand', kante: 'a' }],
    fotos: [{ id: 'f1', sha256: '1', tag: '2026-12-01', stelle_id: 's1', gewerk_id: 'g1', phase_id: 'p1' }],
    kosten_gewerke: [{ id: 'g1', bereich: 'Technik', name: 'Elektro', sortierung: 1 }, { id: 'g2', bereich: 'Technik', name: 'Sanitär', sortierung: 2 }, { id: 'gn', bereich: 'Erwerb', name: 'Notar', sortierung: 3 }],
    phasen: [{ id: 'p1', name: 'Rohbau', sortierung: 1 }],
  } });
  const el = mount(html`<${ApiContext.Provider} value=${api}><${GrundrissView} /><//>`);
  await settle();
  return el;
}

describe('Verweise auf die Einstellungen', () => {
  it('ohne Etage führt „Zu den Einstellungen“ direkt zu Etagen & Grundrisse', async () => {
    const api = createMemoryApi({ seed: {} });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${GrundrissView} /><//>`);
    await settle();
    const a = byText(el, 'a', 'Zu den Einstellungen');
    expect(a.getAttribute('href')).toBe('#/einrichtung?seite=etagen');
    expect(el.textContent).not.toContain('Einrichtung');
  });
});

describe('Grundriss-Kopfzeile', () => {
  it('Kopf: Etage, Filter, Bestand, Einstellungen', async () => {
    const el = await setup();
    expect(el.querySelector('select.etage')).not.toBeNull();
    expect(el.querySelector('button.filter-knopf')).not.toBeNull();
    expect(el.querySelector('button.bestand-schalter')).not.toBeNull();
    expect(el.querySelector('a.einstellungen').getAttribute('href')).toBe('#/einrichtung');
  });
  it('Bestandsplan-Schalter nur mit Bestandsplan', async () => {
    const ohne = await setup({ mitBestand: false });
    expect(ohne.querySelector('.bestand-schalter')).toBeNull();
    document.body.innerHTML = '';
    const mit = await setup();
    await click(mit.querySelector('.bestand-schalter'));
    expect(mit.querySelector('.bestand-schalter').getAttribute('aria-pressed')).toBe('true');
  });
  it('Filter-Menü: Gewerk wählen dimmt Räume, Knopf zeigt aktiv', async () => {
    const el = await setup();
    expect(el.querySelector('.menue')).toBeNull();
    await click(el.querySelector('.filter-knopf'));
    expect(el.querySelector('.menue[role="menu"]')).not.toBeNull();
    expect(el.querySelector('.menue').textContent).not.toContain('Notar');
    await click(byText(el, '.menue button', 'Elektro'));
    expect(el.querySelector('.filter-knopf').getAttribute('aria-pressed')).toBe('true');
    expect(el.querySelector('[data-raumknopf="ku"]').classList.contains('gedimmt')).toBe(true);
    expect(el.querySelector('[data-raumknopf="bad"]').classList.contains('gedimmt')).toBe(false);
    if (!el.querySelector('.menue')) await click(el.querySelector('.filter-knopf'));
    await click(byText(el, '.menue button', 'Alle Gewerke'));
    expect(el.querySelector('.filter-knopf').getAttribute('aria-pressed')).toBe('false');
  });
  it('Filter-Menü schließt mit Escape', async () => {
    const el = await setup();
    await click(el.querySelector('.filter-knopf'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    expect(el.querySelector('.menue')).toBeNull();
  });
});

describe('Raum im Vollbild', () => {
  it('Zurück-Taste schließt erst die Wand, dann den Raum', async () => {
    const el = await setup();
    await click(el.querySelector('[data-raumknopf="bad"]'));
    await settle();
    await click(el.querySelector('[data-wand="wand:a"]'));
    await settle();
    expect(el.querySelector('.blatt')).not.toBeNull();
    history.back();
    await vi.waitFor(() => expect(el.querySelector('.blatt')).toBeNull());
    expect(el.querySelector('.plan-rahmen.raumansicht')).not.toBeNull();
    history.back();
    await vi.waitFor(() => expect(el.querySelector('[data-raumknopf]')).not.toBeNull());
  });
  it('Zurück-Taste schließt erst das Foto, das Wand-Blatt bleibt', async () => {
    const el = await setup();
    await click(el.querySelector('[data-raumknopf="bad"]'));
    await settle();
    await click(el.querySelector('[data-wand="wand:a"]'));
    await settle();
    await click(el.querySelector('.blatt .thumbs img'));
    await settle();
    expect(el.querySelector('.foto-ansicht')).not.toBeNull();
    history.back();
    await vi.waitFor(() => expect(el.querySelector('.foto-ansicht')).toBeNull());
    await settle();
    expect(el.querySelector('.blatt')).not.toBeNull();
  });
});
