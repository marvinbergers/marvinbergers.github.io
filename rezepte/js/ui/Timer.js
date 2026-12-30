import { html } from '../vendor/htm.js';
import { useEffect, useState } from '../vendor/preact.js';
import { uhr } from '../lib/kochen.js';
import { timer } from '../lib/timer.js';
import { Symbol } from './basis.js';

/** Laufende Timer. Außerhalb des Kochmodus führt ein Tippen dorthin zurück. */
export function Timer({ imKochmodus }) {
  const [, neu] = useState(0);
  useEffect(() => timer.abonniere(() => neu((n) => n + 1)), []);
  if (!timer.liste.length) return null;
  return html`<ul class=${`timer ${imKochmodus ? '' : 'oben'}`} aria-label="Timer">${timer.liste.map((t) => {
    const rest = t.ende - Date.now(); const um = rest <= 0;
    const inhalt = html`<b>${um ? 'Fertig!' : uhr(rest)}</b><span>${t.name}</span>`;
    return html`<li key=${t.id} class=${um ? 'um' : ''} role=${um ? 'alert' : undefined}>${imKochmodus ? html`<div>${inhalt}</div>` : html`<a href=${t.weg}>${inhalt}</a>`}
      <button type="button" class="rund" aria-label=${`Timer ${t.name} beenden`} onClick=${() => timer.weg(t.id)}><${Symbol} name="zu" /></button></li>`;
  })}</ul>`;
}
