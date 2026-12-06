// Grundriss mit Räumen. Tipp auf einen Raum: Raum groß, dann eine Wand (oder Boden/Decke) antippen.
// Zwei Finger: zoomen und verschieben. Ein Finger verschiebt, sobald hineingezoomt ist.
import { html } from '../vendor/htm.js';
import { useState, useRef, useEffect } from '../vendor/preact.js';
import { Symbol } from './symbole.js';
import { fitTransform } from '../lib/geometry.js';
import { fitView } from '../lib/rooms.js';
import { roomAt, polyBox, raumPunkt, wandNamen, kanten, uhrzeigersinn } from '../lib/polygon.js';

const SCHWELLE = 8; // px: kürzere Bewegung gilt als Tipp

/** Ansicht begrenzen: der Plan gibt höchstens `rand` (Anteil des Rahmens) frei, x ∈ [w − w·s − rand·w, rand·w].
 *  Übersicht: rand 0. Raumansicht: rand ½, damit auch ein Raum am Planrand mittig stehen kann. */
export function begrenze(a, w, h, rand = 0) {
  if (!w || !h) return a;
  const klemme = (v, groesse) => Math.min(rand * groesse, Math.max(groesse - groesse * a.s - rand * groesse, v));
  return { s: a.s, x: klemme(a.x, w), y: klemme(a.y, h) };
}

export function FloorPlan({
  etage, planUrl, bestandUrl, raeume = [], raumZahlen = {}, gedimmt = new Set(), aktiverRaum = null, wandZahlen = {},
  onRoom = () => {}, onWand = () => {}, onQuickPhoto = () => {}, kopf = null, ohneSchnellfoto = false, bestand = false,
}) {
  const inhalt = useRef(null);
  const rahmen = useRef(null);
  const pointer = useRef(new Map());
  const pinch = useRef(null);
  const zug = useRef(null); // Ein-Finger-Verschieben: { id, start, ansicht, bewegt }
  const gezoomt = useRef(false); // nach einer Zwei-Finger-Geste keinen Raum-Tipp auslösen
  const [ansicht, setAnsicht] = useState({ s: 1, x: 0, y: 0 });
  const aspect = etage?.plan_breite && etage?.plan_hoehe ? etage.plan_breite / etage.plan_hoehe : 1;

  // Raum aktiv → auf ihn zoomen; kein Raum → Gesamtansicht.
  useEffect(() => {
    const r = rahmen.current;
    if (!(aktiverRaum?.ecken?.length >= 3) || !r?.clientWidth) { setAnsicht({ s: 1, x: 0, y: 0 }); return; }
    const frame = { w: r.clientWidth, h: r.clientHeight };
    setAnsicht(begrenze(fitView(polyBox(aktiverRaum.ecken), frame, 0.12, frame), frame.w, frame.h, 0.5));
  }, [aktiverRaum?.id]);

  const toPlan = (e) => {
    const r = inhalt.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };

  /** Nach einem Verschieben den folgenden Klick verwerfen (auch auf Punkten und Wandknöpfen). */
  const nachZug = (e) => {
    if (!gezoomt.current) return false;
    gezoomt.current = false; e.stopPropagation(); return true;
  };

  function tipp(e) {
    if (gezoomt.current) { gezoomt.current = false; return; }
    if (e.target.closest?.('.raum-punkt')) return; // der Punkt hat einen eigenen Klick
    const raum = roomAt(toPlan(e), raeume);
    if (raum && raum.id !== aktiverRaum?.id) onRoom(raum);
  }
  const rahmenMass = () => ({ w: rahmen.current?.clientWidth ?? 0, h: rahmen.current?.clientHeight ?? 0, rand: aktiverRaum ? 0.5 : 0 });
  function down(e) {
    pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointer.current.size === 1) {
      gezoomt.current = false; // neue Berührung: eine alte Klick-Sperre gilt nicht mehr
      zug.current = { id: e.pointerId, start: { x: e.clientX, y: e.clientY }, ansicht, bewegt: false };
    }
    if (pointer.current.size === 2) {
      zug.current = null;
      const [a, b] = [...pointer.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), m: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ansicht };
    }
  }
  function move(e) {
    if (!pointer.current.has(e.pointerId)) return;
    pointer.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointer.current.size === 2) {
      const [a, b] = [...pointer.current.values()];
      const p = pinch.current;
      const s = Math.min(6, Math.max(1, p.ansicht.s * (Math.hypot(a.x - b.x, a.y - b.y) / p.d)));
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const k = s / p.ansicht.s;
      gezoomt.current = true;
      const { w, h, rand } = rahmenMass();
      setAnsicht(begrenze({ s, x: m.x - k * (p.m.x - p.ansicht.x), y: m.y - k * (p.m.y - p.ansicht.y) }, w, h, rand));
      return;
    }
    const z = zug.current;
    if (!z || z.id !== e.pointerId) return;
    const dx = e.clientX - z.start.x; const dy = e.clientY - z.start.y;
    if (!z.bewegt && Math.hypot(dx, dy) < SCHWELLE) return;
    if (!z.bewegt) {
      // Erst beim Verschieben festhalten – beim Aufsetzen würde es Klicks auf Wandknöpfe zum Plan umleiten.
      try { e.currentTarget?.setPointerCapture?.(e.pointerId); } catch { /* nicht überall verfügbar */ }
    }
    z.bewegt = true;
    gezoomt.current = true; // der folgende Klick wählt keinen Raum
    if (z.ansicht.s <= 1) return;
    const { w, h, rand } = rahmenMass();
    setAnsicht(begrenze({ s: z.ansicht.s, x: z.ansicht.x + dx, y: z.ansicht.y + dy }, w, h, rand));
  }
  function up(e) {
    pointer.current.delete(e.pointerId);
    if (pointer.current.size < 2) pinch.current = null;
    if (zug.current?.id === e.pointerId || pointer.current.size === 0) zug.current = null;
  }

  // Knöpfe zoomen zur Mitte des sichtbaren Ausschnitts hin.
  const zoom = (f) => setAnsicht((a) => {
    const s = Math.min(6, Math.max(1, a.s * f));
    const r = rahmen.current; const cx = (r?.clientWidth ?? 0) / 2; const cy = (r?.clientHeight ?? 0) / 2;
    const k = s / a.s;
    return s === 1 ? { s: 1, x: 0, y: 0 } : begrenze({ s, x: cx - k * (cx - a.x), y: cy - k * (cy - a.y) }, r?.clientWidth ?? 0, r?.clientHeight ?? 0);
  });

  let bestandStil = '';
  if (bestand && etage?.bestand_passpunkte) {
    const t = fitTransform(etage.bestand_passpunkte.plan, etage.bestand_passpunkte.bestand);
    bestandStil = `transform: translate(${t.tx}%, ${t.ty}%) rotate(${t.rotation}rad) scale(${t.scale}); transform-origin: 0 0;`;
  }
  const gegen = `scale(${Math.round((1 / ansicht.s) * 1e4) / 1e4})`; // Beschriftungen bleiben gleich groß
  const mitEcken = raeume.filter((r) => r.ecken?.length >= 3);
  const aktiv = aktiverRaum?.ecken?.length >= 3 ? { ...aktiverRaum, ecken: uhrzeigersinn(aktiverRaum.ecken) } : null;
  const namen = aktiv ? wandNamen(aktiv, etage?.nord_grad ?? 0, aspect) : new Map();
  const punkte = (e) => e.map((p) => `${p.x},${p.y}`).join(' ');
  // Wandknöpfe auf der Mitte ihrer Linie, leicht nach innen versetzt
  const wandKnoepfe = aktiv ? kanten(aktiv.ecken).map((k) => {
    const mx = (k.a.x + k.b.x) / 2; const my = (k.a.y + k.b.y) / 2;
    const dx = (k.b.x - k.a.x) * aspect; const dy = k.b.y - k.a.y; const l = Math.hypot(dx, dy) || 1;
    const versatz = 3.5 / ansicht.s; // in Prozent der Planhöhe
    const x = mx + ((-dy / l) * versatz) / aspect; const y = my + (dx / l) * versatz;
    const key = `wand:${k.id}`;
    return html`<button class="wand" data-wand=${key} style=${`left:${x}%;top:${y}%;transform:translate(-50%,-50%) ${gegen}`}
      onClick=${(e) => { if (nachZug(e)) return; e.stopPropagation(); onWand({ seite: 'wand', kante: k.id }); }}>
      ${namen.get(k.id)}${wandZahlen[key] ? html` <span class="zahl">${wandZahlen[key]}</span>` : ''}</button>`;
  }) : null;
  const bdKnopf = (seite, text) => html`<button class="wand" data-wand=${seite} onClick=${() => onWand({ seite })}>
    ${text}${wandZahlen[seite] ? html` <span class="zahl">${wandZahlen[seite]}</span>` : ''}</button>`;

  // Ungezoomt darf ein senkrechtes Wischen die Seite scrollen (Tablet); gezoomt gehört jede Geste dem Plan.
  const beruehrung = ansicht.s > 1 ? 'none' : 'pan-y';
  // Bei pan-y könnte der Browser zwei Finger als Scrollen deuten und den Zoom abbrechen: dann selbst verhindern.
  useEffect(() => {
    const r = rahmen.current;
    if (!r) return undefined;
    const zweiFinger = (e) => { if (e.touches?.length >= 2) e.preventDefault(); };
    r.addEventListener('touchstart', zweiFinger, { passive: false });
    r.addEventListener('touchmove', zweiFinger, { passive: false });
    return () => { r.removeEventListener('touchstart', zweiFinger); r.removeEventListener('touchmove', zweiFinger); };
  }, []);
  return html`<div class="grundriss">
    <div class="grundriss-kopf">
      ${aktiverRaum ? html`<button class="pille zurueck" onClick=${() => onRoom(null)}>‹ ${etage?.name ?? 'Grundriss'}</button>
        <b class="pille raumname flex1">${aktiverRaum.name}</b>
        ${!ohneSchnellfoto && html`<button class="raumkamera primaer" aria-label="Foto im Raum" onClick=${onQuickPhoto}><${Symbol} name="kamera" /></button>`}` : kopf}
      ${!aktiverRaum && html`<button class="zoom" aria-label="Vergrößern" onClick=${() => zoom(1.4)}>+</button>
      <button class="zoom" aria-label="Verkleinern" onClick=${() => zoom(1 / 1.4)}>−</button>`}
      ${!ohneSchnellfoto && !aktiverRaum && html`<button class="schnellfoto primaer fab" aria-label="Schnellfoto" onClick=${onQuickPhoto}><${Symbol} name="kamera" size=${27} /></button>`}
    </div>
    <div class=${`plan-rahmen${aktiverRaum ? ' raumansicht' : ''}`} ref=${rahmen} style=${`--seiten: ${aspect}; touch-action: ${beruehrung}`}>
      <div class="plan-inhalt" ref=${inhalt} data-gesten=${beruehrung}
        style=${`transform: translate(${ansicht.x}px, ${ansicht.y}px) scale(${ansicht.s}); aspect-ratio: ${aspect}; touch-action: ${beruehrung};`}
        onClick=${tipp} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}>
        ${planUrl ? html`<img class="plan-bild" src=${planUrl} alt=${`Grundriss ${etage?.name ?? ''}`} draggable="false" />`
                  : html`<p class="hinweis">Noch kein Grundriss für diese Etage. Unter ⚙︎ Einstellungen → Etagen & Grundrisse hochladen.</p>`}
        ${bestand && bestandUrl && html`<img class="plan-bestand" src=${bestandUrl} alt="Bestandsplan" style=${bestandStil} draggable="false" />`}
        ${!aktiverRaum && mitEcken.map((r) => {
          const p = raumPunkt(r, aspect);
          return p && html`<button class=${`raum-punkt${gedimmt.has(r.id) ? ' gedimmt' : ''}`} data-raum=${r.id} aria-label=${r.name} title=${r.name}
            style=${`left:${p.x}%;top:${p.y}%;transform:translate(-50%,-50%) ${gegen}`} onClick=${(e) => { if (!nachZug(e)) onRoom(r); }}></button>`;
        })}
        ${aktiv && html`<svg class="raum-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path class="raum-dunkel" fill-rule="evenodd" d=${`M-1000 -1000H1100V1100H-1000Z M${punkte(aktiv.ecken).replace(/ /g, ' L')}Z`} />
          <polygon class="raum-umriss" points=${punkte(aktiv.ecken)} vector-effect="non-scaling-stroke" />
        </svg>`}
        ${wandKnoepfe}
      </div>
    </div>
    ${!aktiverRaum && mitEcken.length > 0 && html`<div class="raumknoepfe">
      ${[...mitEcken].sort((a, b) => a.name.localeCompare(b.name, 'de')).map((r) => html`<button data-raumknopf=${r.id}
        class=${gedimmt.has(r.id) ? 'gedimmt' : ''} onClick=${() => onRoom(r)}>${r.name}${raumZahlen[r.id] > 0 ? html` <span class="zahl">${raumZahlen[r.id]}</span>` : ''}</button>`)}
    </div>`}
    ${aktiv && html`<div class="knopfgitter boden-decke">${bdKnopf('boden', 'Boden')}${bdKnopf('decke', 'Decke')}</div>`}
  </div>`;
}
