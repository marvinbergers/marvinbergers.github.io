// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
import { render } from '../../bautagebuch/js/vendor/preact.js';
import { FloorPlan } from '../../bautagebuch/js/ui/FloorPlan.js';
import { StellePanel } from '../../bautagebuch/js/ui/StellePanel.js';
import { filterStellen, pickEtage } from '../../bautagebuch/js/lib/filter.js';

const etage = { id: 'e1', name: 'EG', plan_key: 'plaene/eg.png', plan_breite: 1000, plan_hoehe: 1000, nord_grad: 0 };
const P = (id, x, y) => ({ id, x, y });
const bad = { id: 'bad', name: 'Bad', ecken: [P('a', 0, 0), P('b', 20, 0), P('c', 20, 30), P('d', 0, 30)] };
const kueche = { id: 'ku', name: 'Küche', ecken: [P('a', 50, 0), P('b', 100, 0), P('c', 100, 40), P('d', 50, 40)] };

async function setup(props = {}) {
  const cb = { onRoom: vi.fn(), onWand: vi.fn(), onQuickPhoto: vi.fn() };
  const el = mount(html`<${FloorPlan} etage=${etage} planUrl="x.png" raeume=${[bad, kueche]} raumZahlen=${{ bad: 3 }} ...${cb} ...${props} />`);
  await flush();
  const flaeche = el.querySelector('.plan-inhalt');
  flaeche.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 1000, right: 1000, bottom: 1000 });
  return { el, cb, flaeche };
}
const tippe = async (el, x, y) => { el.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true })); await flush(); };

beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });

describe('Etagenwahl', () => {
  it('öffnet die zuletzt benutzte Etage, sonst die erste', () => {
    const etagen = [{ id: 'a', sortierung: 1 }, { id: 'b', sortierung: 2 }];
    expect(pickEtage(etagen, null).id).toBe('a');
    expect(pickEtage(etagen, 'b').id).toBe('b');
    expect(pickEtage(etagen, 'weg').id).toBe('a');
  });
});

describe('FloorPlan mit Räumen', () => {
  it('Tipp in eine Raumfläche wählt den Raum', async () => {
    const { cb, flaeche } = await setup();
    await tippe(flaeche, 100, 100);
    expect(cb.onRoom).toHaveBeenCalledWith(bad);
  });
  it('Tipp neben alle Räume tut nichts', async () => {
    const { cb, flaeche } = await setup();
    await tippe(flaeche, 300, 800);
    expect(cb.onRoom).not.toHaveBeenCalled();
  });
  it('Übersicht: je Raum nur ein schlichter Punkt – keine Flächen, keine Zahl, kein Symbol', async () => {
    const { el, cb } = await setup();
    expect(el.querySelectorAll('.raum-svg polygon')).toHaveLength(0);
    const punkt = el.querySelector('.raum-punkt[data-raum="bad"]');
    expect(punkt).not.toBeNull();
    expect(punkt.textContent.trim()).toBe('');
    expect([punkt.style.left, punkt.style.top]).toEqual(['10%', '15%']);
    await click(punkt);
    expect(cb.onRoom).toHaveBeenCalledWith(bad);
  });
  it('L-Raum: Punkt liegt sicher im Raum', async () => {
    const l = { id: 'l', name: 'Wohnen', ecken: [P('a', 0, 0), P('b', 40, 0), P('c', 40, 20), P('d', 20, 20), P('e', 20, 60), P('f', 0, 60)] };
    const { el, cb, flaeche } = await setup({ raeume: [l] });
    const p = el.querySelector('.raum-punkt[data-raum="l"]');
    expect(parseFloat(p.style.left)).toBeLessThan(20);
    await tippe(flaeche, 300, 100); // oberer Teil des L
    expect(cb.onRoom).toHaveBeenCalledWith(l);
  });
  it('kein Ziehen mehr: Drücken und Ziehen legt nichts an', async () => {
    const { el, cb, flaeche } = await setup();
    for (const [t, x] of [['pointerdown', 300], ['pointermove', 400], ['pointerup', 500]]) {
      const e = new MouseEvent(t, { clientX: x, clientY: 800, bubbles: true }); Object.defineProperty(e, 'pointerId', { value: 1 }); flaeche.dispatchEvent(e);
    }
    await flush();
    expect(el.querySelector('input[name=stellenname]')).toBeNull();
    expect(cb.onRoom).not.toHaveBeenCalled();
  });
  it('Raumansicht: ein Knopf je Wandlinie (mit Namen und Zahl) plus Boden und Decke', async () => {
    const { el, cb } = await setup({ aktiverRaum: bad, wandZahlen: { 'wand:a': 2, boden: 1 } });
    const knoepfe = [...el.querySelectorAll('[data-wand]')].map((k) => k.dataset.wand);
    expect(knoepfe.sort()).toEqual(['boden', 'decke', 'wand:a', 'wand:b', 'wand:c', 'wand:d']);
    expect(el.querySelector('[data-wand="wand:a"]').textContent).toContain('Nordwand');
    expect(el.querySelector('[data-wand="wand:a"]').textContent).toContain('2');
    expect(el.querySelector('[data-wand="wand:b"]').textContent).toContain('Ostwand');
    expect(el.querySelectorAll('.raum-svg polygon')).toHaveLength(1); // Umriss hervorgehoben
    await click(el.querySelector('[data-wand="wand:c"]'));
    expect(cb.onWand).toHaveBeenCalledWith({ seite: 'wand', kante: 'c' });
    await click(el.querySelector('[data-wand="boden"]'));
    expect(cb.onWand).toHaveBeenCalledWith({ seite: 'boden' });
  });
  it('Raumansicht: „‹ EG“ führt zurück', async () => {
    const { el, cb } = await setup({ aktiverRaum: bad });
    expect(el.querySelector('button.zurueck').textContent.trim()).toBe('‹ EG');
    await click(el.querySelector('button.zurueck'));
    expect(cb.onRoom).toHaveBeenCalledWith(null);
  });
  it('Raumansicht: eigene Kamera, kein schwebender Knopf', async () => {
    const { el, cb } = await setup({ aktiverRaum: bad });
    expect(el.querySelector('button.fab')).toBeNull();
    await click(el.querySelector('button.raumkamera'));
    expect(cb.onQuickPhoto).toHaveBeenCalled();
  });
  it('ungezoomt darf die Seite scrollen, gezoomt nicht', async () => {
    // jsdom verwirft touch-action im Stil; der Wert steht zusätzlich in data-gesten (echter Stil: e2e Tablet-Test).
    const { el, flaeche } = await setup();
    expect(flaeche.dataset.gesten).toBe('pan-y');
    await click(el.querySelector('button[aria-label="Vergrößern"]'));
    await click(el.querySelector('button[aria-label="Vergrößern"]'));
    expect(flaeche.dataset.gesten).toBe('none');
  });
  it('zwei Finger: Browser darf nicht scrollen, ein Finger schon', async () => {
    const { el } = await setup();
    const rahmen = el.querySelector('.plan-rahmen');
    const beruehre = (n) => { const e = new Event('touchmove', { bubbles: true, cancelable: true }); Object.defineProperty(e, 'touches', { value: Array(n).fill({}) }); rahmen.dispatchEvent(e); return e.defaultPrevented; };
    expect(beruehre(2)).toBe(true);
    expect(beruehre(1)).toBe(false);
  });
  it('Schnellfoto-Knopf ist immer da', async () => {
    const { el, cb } = await setup();
    await click(el.querySelector('button.schnellfoto'));
    expect(cb.onQuickPhoto).toHaveBeenCalled();
  });
  it('Bestand kommt von außen', async () => {
    const pp = { plan: [{ x: 0, y: 0 }, { x: 100, y: 0 }], bestand: [{ x: 0, y: 0 }, { x: 100, y: 0 }] };
    const { el } = await setup({ etage: { ...etage, bestand_key: 'plaene/alt.png', bestand_passpunkte: pp }, bestandUrl: 'alt.png', bestand: true });
    expect(el.querySelector('img.plan-bestand')).not.toBeNull();
    expect(el.querySelector('.bestand-schalter')).toBeNull();
  });
  it('Räume ohne passende Fotos werden beim Filtern abgedunkelt', async () => {
    const { el } = await setup({ gedimmt: new Set(['ku']) });
    expect(el.querySelector('.raum-punkt[data-raum="ku"]').classList.contains('gedimmt')).toBe(true);
    expect(el.querySelector('.raum-punkt[data-raum="bad"]').classList.contains('gedimmt')).toBe(false);
  });
});

describe('Raumknöpfe', () => {
  const texte = (el) => [...el.querySelectorAll('[data-raumknopf]')].map((b) => b.textContent.replace(/\s+/g, ' ').trim());
  it('Raumknöpfe alphabetisch mit Fotozahl', async () => {
    const { el } = await setup({ raeume: [kueche, bad] });
    expect(texte(el)).toEqual(['Bad 3', 'Küche']);
  });
  it('Raumknopf öffnet den Raum', async () => {
    const { el, cb } = await setup();
    await click(el.querySelector('[data-raumknopf="ku"]'));
    expect(cb.onRoom).toHaveBeenCalledWith(kueche);
  });
  it('Raumknöpfe fehlen in der Raumansicht und für Räume ohne Fläche', async () => {
    const ohne = await setup({ raeume: [bad, kueche, { id: 'x', name: 'Keller', ecken: null }] });
    expect(ohne.el.querySelector('[data-raumknopf="x"]')).toBeNull();
    document.body.innerHTML = '';
    const { el } = await setup({ aktiverRaum: bad });
    expect(el.querySelector('.raumknoepfe')).toBeNull();
  });
  it('gefiltert: Raumknopf ohne passende Fotos gedimmt', async () => {
    const { el } = await setup({ gedimmt: new Set(['ku']) });
    expect(el.querySelector('[data-raumknopf="ku"]').classList.contains('gedimmt')).toBe(true);
    expect(el.querySelector('[data-raumknopf="bad"]').classList.contains('gedimmt')).toBe(false);
  });
});

describe('Ein Finger verschiebt', () => {
  const zeiger = (el, typ, x, y, id = 1) => {
    const e = new MouseEvent(typ, { clientX: x, clientY: y, bubbles: true }); Object.defineProperty(e, 'pointerId', { value: id }); el.dispatchEvent(e);
  };
  const lage = (flaeche) => {
    const m = flaeche.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/);
    return { x: Number(m[1]), y: Number(m[2]), s: Number(m[3]) };
  };
  async function gezoomt() {
    const r = await setup();
    const rahmen = r.el.querySelector('.plan-rahmen');
    Object.defineProperty(rahmen, 'clientWidth', { value: 1000 }); Object.defineProperty(rahmen, 'clientHeight', { value: 1000 });
    const plus = r.el.querySelector('button[aria-label=Vergrößern]');
    await click(plus); await click(plus);
    return r;
  }
  const wisch = async (flaeche, von, nach) => { zeiger(flaeche, 'pointerdown', ...von); zeiger(flaeche, 'pointermove', ...nach); zeiger(flaeche, 'pointerup', ...nach); await flush(); };

  it('gezoomt: ein Finger verschiebt den Plan', async () => {
    const { flaeche } = await gezoomt();
    const vorher = lage(flaeche);
    expect(vorher.s).toBeGreaterThan(1);
    await wisch(flaeche, [500, 500], [400, 450]);
    const nachher = lage(flaeche);
    expect(nachher.x).toBeCloseTo(vorher.x - 100, 3);
    expect(nachher.y).toBeCloseTo(vorher.y - 50, 3);
  });
  it('Verschieben, das über einem Raum endet, öffnet ihn nicht', async () => {
    const { flaeche, cb } = await gezoomt();
    await wisch(flaeche, [150, 150], [100, 100]);
    await tippe(flaeche, 100, 100);
    expect(cb.onRoom).not.toHaveBeenCalled();
  });
  it('Bewegung unter 8 px bleibt ein Tipp', async () => {
    const { flaeche, cb } = await gezoomt();
    await wisch(flaeche, [105, 100], [100, 100]);
    await tippe(flaeche, 100, 100);
    expect(cb.onRoom).toHaveBeenCalled();
  });
  it('nach einem Verschieben ohne Klick wirkt der nächste Tipp', async () => {
    const { flaeche, cb } = await gezoomt();
    await wisch(flaeche, [600, 600], [500, 500]); // Browser schickt hier keinen Klick
    zeiger(flaeche, 'pointerdown', 100, 100); zeiger(flaeche, 'pointerup', 100, 100);
    await tippe(flaeche, 100, 100);
    expect(cb.onRoom).toHaveBeenCalled();
  });
  it('Raumansicht eines Randraums: erstes Verschieben springt nicht', async () => {
    const cb = { onRoom: vi.fn(), onWand: vi.fn(), onQuickPhoto: vi.fn() };
    const ansicht = (aktiv) => html`<${FloorPlan} etage=${etage} planUrl="x.png" raeume=${[bad, kueche]} aktiverRaum=${aktiv} ...${cb} />`;
    const el = mount(ansicht(null)); await flush();
    const rahmen = el.querySelector('.plan-rahmen');
    Object.defineProperty(rahmen, 'clientWidth', { value: 1000 }); Object.defineProperty(rahmen, 'clientHeight', { value: 1000 });
    render(ansicht(bad), el); await flush();
    const flaeche = el.querySelector('.plan-inhalt');
    const vor = lage(flaeche);
    expect(vor.x).toBeGreaterThan(0); // Randraum bleibt mittig
    await wisch(flaeche, [500, 500], [490, 495]);
    const nach = lage(flaeche);
    expect(nach.x).toBeCloseTo(vor.x - 10, 3);
    expect(nach.y).toBeCloseTo(vor.y - 5, 3);
    await wisch(flaeche, [500, 500], [5500, 5500]);
    expect(lage(flaeche).x).toBeLessThanOrEqual(500); // höchstens halber Rahmen frei
  });
  it('nach einem Verschieben öffnet ein Klick auf einen Raumpunkt nichts', async () => {
    const { el, flaeche, cb } = await gezoomt();
    await wisch(flaeche, [150, 150], [100, 100]);
    el.querySelector('.raum-punkt[data-raum="bad"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await flush();
    expect(cb.onRoom).not.toHaveBeenCalled();
  });
  it('nach einem Verschieben löst ein Klick auf einen Wandknopf nichts aus', async () => {
    const { el, flaeche, cb } = await setup({ aktiverRaum: bad });
    await wisch(flaeche, [150, 150], [100, 100]);
    el.querySelector('[data-wand^="wand:"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await flush();
    expect(cb.onWand).not.toHaveBeenCalled();
  });
  it('ungezoomt verschiebt ein Finger nichts', async () => {
    const { flaeche } = await setup();
    await wisch(flaeche, [500, 500], [300, 300]);
    expect(lage(flaeche)).toEqual({ x: 0, y: 0, s: 1 });
  });
  it('Verschieben bleibt im Rahmen', async () => {
    const { flaeche } = await gezoomt();
    await wisch(flaeche, [500, 500], [5500, 5500]);
    expect(lage(flaeche)).toMatchObject({ x: 0, y: 0 });
    await wisch(flaeche, [500, 500], [-5500, -5500]);
    const l = lage(flaeche);
    expect(l.x).toBeCloseTo(1000 - 1000 * l.s, 3);
    expect(l.y).toBeCloseTo(1000 - 1000 * l.s, 3);
  });
  it('zweiter Finger während des Verschiebens übernimmt den Zoom', async () => {
    const { flaeche, cb } = await gezoomt();
    const s0 = lage(flaeche).s;
    zeiger(flaeche, 'pointerdown', 400, 500, 1); zeiger(flaeche, 'pointermove', 380, 500, 1);
    zeiger(flaeche, 'pointerdown', 600, 500, 2);
    zeiger(flaeche, 'pointermove', 300, 500, 1); zeiger(flaeche, 'pointermove', 700, 500, 2);
    zeiger(flaeche, 'pointerup', 300, 500, 1); zeiger(flaeche, 'pointerup', 700, 500, 2);
    await flush();
    await tippe(flaeche, 700, 500);
    expect(lage(flaeche).s).toBeGreaterThan(s0);
    expect(cb.onRoom).not.toHaveBeenCalled();
  });
});

describe('Filter', () => {
  it('blendet Stellen ohne passende Fotos aus', () => {
    const st = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    const fotos = [{ stelle_id: 'a', gewerk_id: 'elektro', phase_id: 'p1' }, { stelle_id: 'b', gewerk_id: 'sanitaer', phase_id: 'p4' }];
    expect(filterStellen(st, fotos, { gewerk_id: 'elektro' }).map((s) => s.id)).toEqual(['a']);
    expect(filterStellen(st, fotos, {}).map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('Wand-Ansicht', () => {
  const phasen = [{ id: 'p1', name: 'Bestand vor Umbau', sortierung: 1 }, { id: 'p4', name: 'Installation', sortierung: 4 }];
  it('zeigt Titel, Anzahl und Zeitleiste nach Phase', async () => {
    const fotos = [{ id: 'f1', phase_id: 'p4', tag: '2027-03-17' }, { id: 'f2', phase_id: 'p1', tag: '2027-01-02' }, { id: 'f3', tag: '2027-01-03' }];
    const el = mount(html`<${StellePanel} titel="Bad – Nordwand" fotos=${fotos} phasen=${phasen} thumb=${() => ''} />`);
    await flush();
    expect(el.textContent).toContain('Bad – Nordwand');
    expect(el.textContent).toContain('3 Fotos');
    const kopf = [...el.querySelectorAll('.zeitleiste h4')].map((h) => h.textContent);
    expect(kopf[0]).toContain('Bestand vor Umbau');
    expect(kopf[1]).toContain('Installation');
    expect(kopf[2]).toContain('Ohne Phase');
  });
});
