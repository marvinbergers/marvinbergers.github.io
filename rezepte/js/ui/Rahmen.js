// Der App-Rahmen: Kopf mit runden Knöpfen, Leiste, Fenster von unten.
import { html } from '../vendor/htm.js';
import { useEffect, useLayoutEffect, useRef, useState } from '../vendor/preact.js';
import { zurueck as gehZurueck } from '../lib/weg.js';
import { Symbol } from './basis.js';

/** Schwebender Kopf. Ist die große Überschrift aus dem Bild gerollt, steht der Titel klein in der Mitte. */
export function Kopf({ titel, zurueck, links, children }) {
  const el = useRef(null);
  const [zu, setZu] = useState(false);
  useLayoutEffect(() => {
    const pruefe = () => { const h = el.current?.parentElement.querySelector('h1'); if (h) setZu(h.getBoundingClientRect().bottom < el.current.getBoundingClientRect().bottom - 8); };
    pruefe();
    window.addEventListener('scroll', pruefe, { passive: true });
    return () => window.removeEventListener('scroll', pruefe);
  }, []);
  return html`<div ref=${el} class=${`kopf ${zu ? 'zu' : ''}`}>
    ${links ?? (zurueck ? html`<a class="rund glas" href=${zurueck} aria-label="Zurück" onClick=${(e) => { e.preventDefault(); gehZurueck(zurueck); }}><${Symbol} name="zurueck" /></a>` : html`<span></span>`)}
    <span class="klein-titel" aria-hidden="true">${titel}</span>
    <div class="kopf-rechts">${children}</div></div>`;
}

/** Fenster, das am Handy von unten hochfährt. Schließt über X, Tippen daneben oder Herunterziehen. */
export function Blatt({ titel, zu, children }) {
  const el = useRef(null); const zug = useRef(null);
  useEffect(() => { el.current.showModal(); }, []);
  const schliesse = () => {
    const d = el.current;
    if (!d || d.classList.contains('geht')) return;
    d.classList.add('geht'); d.style.translate = '';
    setTimeout(zu, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 220);
  };
  const ziehe = (e) => { if (zug.current == null) return; const y = Math.max(0, e.touches[0].clientY - zug.current); el.current.style.translate = `0 ${y}px`; };
  const lass = () => { const y = parseFloat(el.current.style.translate.split(' ')[1]) || 0; zug.current = null; if (y > 80) schliesse(); else el.current.style.translate = ''; };
  return html`<dialog ref=${el} class="fenster" aria-label=${titel} onCancel=${(e) => { e.preventDefault(); schliesse(); }} onClick=${(e) => { if (e.target === el.current) schliesse(); }}>
    <div class="fenster-kopf" onTouchStart=${(e) => { zug.current = e.touches[0].clientY; }} onTouchMove=${ziehe} onTouchEnd=${lass} onTouchCancel=${lass}>
      <span class="griff" aria-hidden="true"></span><button type="button" class="rund" aria-label="Schließen" onClick=${schliesse}><${Symbol} name="zu" /></button><h2>${titel}</h2><span></span></div>
    <div class="fenster-inhalt">${children}</div></dialog>`;
}

/** Zeile einer Liste mit Symbol und Pfeil, als Link oder Knopf. */
export function Zeile({ sym, titel, text, href, klick }) {
  const inhalt = html`<span class="zeilen-sym"><${Symbol} name=${sym} /></span><span class="zeilen-text">${titel}${text && html`<small>${text}</small>`}</span><${Symbol} name="vor" />`;
  return html`<li>${href ? html`<a href=${href}>${inhalt}</a>` : html`<button type="button" onClick=${klick}>${inhalt}</button>`}</li>`;
}

export function Leiste({ an }) {
  const [neu, setNeu] = useState(false);
  useEffect(() => { const f = () => setNeu(false); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, []);
  const teil = (ziel, name, text, nr) => html`<a href=${ziel} aria-current=${an === nr ? 'page' : undefined}><${Symbol} name=${name} /><span>${text}</span></a>`;
  return html`<nav class="leiste" aria-label="Bereiche" style=${`--i:${an}`}><span class="leiste-pille" aria-hidden="true"></span>
      ${teil('#/', 'rezepte', 'Rezepte', 0)}${teil('#/woche', 'woche', 'Woche', 1)}
      <button type="button" aria-haspopup="dialog" onClick=${() => setNeu(true)}><${Symbol} name="neu" /><span>Neu</span></button>
      ${teil('#/mehr', 'mehr', 'Mehr', 3)}</nav>
    ${neu && html`<${Blatt} titel="Neues Rezept" zu=${() => setNeu(false)}><ul class="gruppe">
      <${Zeile} sym="stift" titel="Selbst eintragen" text="Auch mit eingefügtem Text" href="#/neu" />
      <${Zeile} sym="link" titel="Von einer Webseite holen" text="Link oder Rezepttext einfügen" href="#/link" />
      <${Zeile} sym="kamera" titel="HelloFresh-Karten einlesen" text="Vorder- und Rückseiten, auch viele" href="#/karten" /></ul><//>`}`;
}
