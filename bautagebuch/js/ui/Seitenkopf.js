// Kopfzeile der Seiten (außer Grundriss): Titel groß links, eigene Pillen daneben, rechts Einstellungen.
import { html } from '../vendor/htm.js';
import { Symbol } from './symbole.js';

export function Seitenkopf({ titel, zahnrad = true, children }) {
  return html`<div class="seitenkopf">
    ${titel && html`<h1>${titel}</h1>`}
    ${children}
    <span class="flex1"></span>
    ${zahnrad && html`<a class="pille einstellungen" href="#/einrichtung" aria-label="Einstellungen"><${Symbol} name="zahnrad" /></a>`}
  </div>`;
}
