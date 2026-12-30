import { html } from '../vendor/htm.js';
import { useEffect } from '../vendor/preact.js';
import { zeiten, zutatenImSchritt } from '../lib/kochen.js';
import { timer } from '../lib/timer.js';
import { haltWach } from '../lib/wach.js';
import { schrittText, zeigeMenge } from '../lib/zutaten.js';
import { Symbol, useStore } from './basis.js';
import { Timer } from './Timer.js';

/** Kochmodus: ein Schritt je Seite. Der Schritt steht in der Adresse, so geht beim Neuladen nichts verloren. */
export function Kochen({ id, portionen, schritt }) {
  const r = useStore().rezept(id);
  useEffect(haltWach, []);
  if (!r?.schritte.length) return html`<main class="seite nichts"><p>Dieses Rezept hat keine Schritte.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;
  const n = r.schritte.length;
  const i = Math.min(n, Math.max(1, Number(schritt) || 1));
  const adresse = (x) => `#/kochen/${id}:${portionen}/${x}`;
  const gehe = (x) => location.replace(adresse(x));
  const text = schrittText(r.schritte[i - 1].text, portionen);
  const zutaten = zutatenImSchritt(r.zutaten, text);
  return html`<main class="kochen">
    <header><a class="rund" href=${`#/rezept/${id}/${portionen}`} aria-label="Kochmodus beenden"><${Symbol} name="zu" /></a>
      <div><h1>${r.titel}</h1><p class="still-text" aria-live="polite">Schritt ${i} von ${n}, ${portionen} ${portionen === 1 ? 'Portion' : 'Portionen'}</p></div></header>
    <div class="fortschritt" aria-hidden="true">${r.schritte.map((_, x) => html`<span key=${x} class=${x < i ? 'an' : ''}></span>`)}</div>
    <section class="koch-schritt" key=${i}><p>${text}</p>
      ${zeiten(text).length > 0 && html`<div class="reihe">${zeiten(text).map((z) => html`<button type="button" class="knopf still" key=${z.text}
        aria-label=${`Timer ${z.text} starten`} onClick=${() => timer.starte(`Schritt ${i}, ${z.text}`, z.minuten, adresse(i))}><${Symbol} name="uhr" />${z.text}</button>`)}</div>`}
      ${zutaten.length > 0 && html`<ul class="zutaten">${zutaten.map((z, x) => html`<li key=${x}><span class="menge">${zeigeMenge(z, portionen)}</span><span>${z.name}</span></li>`)}</ul>`}
    </section>
    <footer><${Timer} imKochmodus />
      <div class="koch-knoepfe"><button type="button" class="knopf still" disabled=${i === 1} onClick=${() => gehe(i - 1)}>Zurück</button>
        ${i < n ? html`<button type="button" class="knopf" onClick=${() => gehe(i + 1)}>Weiter</button>` : html`<a class="knopf" href=${`#/rezept/${id}/${portionen}`}>Fertig gekocht</a>`}</div></footer>
  </main>`;
}
