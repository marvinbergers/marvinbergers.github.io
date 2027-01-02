import { html } from '../vendor/htm.js';
import { useEffect, useRef, useState } from '../vendor/preact.js';
import { zeiten, zutatenImSchritt } from '../lib/kochen.js';
import { timer } from '../lib/timer.js';
import { ersetze, zurueckNach } from '../lib/weg.js';
import { haltWach } from '../lib/wach.js';
import { schrittText, zeigeMenge } from '../lib/zutaten.js';
import { Symbol, useHoerer, useStore } from './basis.js';
import { klingelAn } from './Mehr.js';
import { Timer } from './Timer.js';

/** Timer mit frei gewählter Zeit, denn nicht jeder Schritt nennt eine. */
function EigenerTimer({ starte, allein }) {
  const [offen, setOffen] = useState(false);
  const [min, setMin] = useState(5);
  if (!offen) return html`<button type="button" class="knopf still" onClick=${() => setOffen(true)}><${Symbol} name="uhr" />${allein ? 'Timer stellen' : 'Andere Zeit'}</button>`;
  return html`<div class="eigener-timer" role="group" aria-label="Timer stellen">
    <button type="button" class="rund" aria-label="Weniger Minuten" disabled=${min <= 1} onClick=${() => setMin(min > 5 ? Math.ceil(min / 5) * 5 - 5 : min - 1)}><${Symbol} name="minus" /></button>
    <span aria-live="polite"><b>${min}</b> Min.</span>
    <button type="button" class="rund" aria-label="Mehr Minuten" disabled=${min >= 240} onClick=${() => setMin(min >= 5 ? min + 5 : min + 1)}><${Symbol} name="neu" /></button>
    <button type="button" class="knopf" onClick=${() => { starte(min); setOffen(false); }}>Starten</button></div>`;
}

/** Angebot, sobald ein Timer läuft: dann ist klar, wofür die Erlaubnis gut ist. */
function KlingelAngebot({ klingel }) {
  useHoerer(klingel); useHoerer(timer);
  return klingel?.stand === 'aus' && timer.liste.length > 0 && html`<button type="button" class="knopf still breit klingel" onClick=${() => klingelAn(klingel)}><${Symbol} name="glocke" />Bei gesperrtem Handy melden</button>`;
}

/** Kochmodus: ein Schritt je Seite. Der Schritt steht in der Adresse, so geht beim Neuladen nichts verloren. */
export function Kochen({ id, portionen, schritt }) {
  const store = useStore();
  const r = store.rezept(id);
  useEffect(haltWach, []);
  const ab = useRef(null);
  if (!r?.schritte.length) return html`<main class="seite nichts"><p>Dieses Rezept hat keine Schritte.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;
  const n = r.schritte.length;
  const i = Math.min(n, Math.max(1, Number(schritt) || 1));
  const adresse = (x) => `#/kochen/${id}:${portionen}/${x}`;
  const gehe = (x) => { if (x >= 1 && x <= n) ersetze(adresse(x)); };
  const rezept = `#/rezept/${id}/${portionen}`;
  const beende = (e) => { e.preventDefault(); zurueckNach(rezept); };
  // Wischen blättert; ganz am Rand gehört die Geste dem iPhone (zurück).
  const wischAb = (e) => { const t = e.touches[0]; ab.current = e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 ? [t.clientX, t.clientY] : null; };
  const wischAuf = (e) => { if (!ab.current) return; const t = e.changedTouches[0]; const dx = t.clientX - ab.current[0]; const dy = t.clientY - ab.current[1]; ab.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) gehe(dx < 0 ? i + 1 : i - 1); };
  const text = schrittText(r.schritte[i - 1].text, portionen);
  const zutaten = zutatenImSchritt(r.zutaten, text);
  return html`<main class="kochen tief" onTouchStart=${wischAb} onTouchEnd=${wischAuf}>
    <header><a class="rund" href=${rezept} onClick=${beende} aria-label="Kochmodus beenden"><${Symbol} name="zu" /></a>
      <div><h1>${r.titel}</h1><p class="still-text" aria-live="polite">Schritt ${i} von ${n}, ${portionen} ${portionen === 1 ? 'Portion' : 'Portionen'}</p></div></header>
    <div class="fortschritt" aria-hidden="true">${r.schritte.map((_, x) => html`<span key=${x} class=${x < i ? 'an' : ''}></span>`)}</div>
    <section class="koch-schritt" key=${i}><p>${text}</p>
      <div class="reihe">${zeiten(text).map((z) => html`<button type="button" class="knopf still" key=${z.text}
        aria-label=${`Timer ${z.text} starten`} onClick=${() => timer.starte(`Schritt ${i}, ${z.text}`, z.minuten, adresse(i), r.titel)}><${Symbol} name="uhr" />Timer ${z.text}</button>`)}
        <${EigenerTimer} key=${i} allein=${!zeiten(text).length} starte=${(min) => timer.starte(`Schritt ${i}, ${min} Min.`, min, adresse(i), r.titel)} /></div>
      ${zutaten.length > 0 && html`<ul class="zutaten">${zutaten.map((z, x) => html`<li key=${x}><span class="menge">${zeigeMenge(z, portionen)}</span><span>${z.name}</span></li>`)}</ul>`}
    </section>
    <footer><${Timer} imKochmodus /><${KlingelAngebot} klingel=${store.klingel} />
      <div class="koch-knoepfe"><button type="button" class="knopf still" disabled=${i === 1} onClick=${() => gehe(i - 1)}>Zurück</button>
        ${i < n ? html`<button type="button" class="knopf" onClick=${() => gehe(i + 1)}>Weiter</button>` : html`<a class="knopf" href=${rezept} onClick=${beende}>Fertig gekocht</a>`}</div></footer>
  </main>`;
}
