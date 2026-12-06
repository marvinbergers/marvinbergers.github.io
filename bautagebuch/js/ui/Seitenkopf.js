// Kopfzeile der Seiten (außer Grundriss): Titel groß links, eigene Pillen daneben, rechts „?“ und Einstellungen.
import { html } from '../vendor/htm.js';
import { Symbol } from './symbole.js';

/** Rechte Pille: „?“ (Hilfe, mit Bereich der Seite) und Zahnrad (Einstellungen). */
export function KopfRechts({ bereich = '', zahnrad = true }) {
  return html`<div class="pille werkzeuge kopf-rechts">
    <a class="hilfe-knopf" href=${bereich ? `#/hilfe?bereich=${bereich}` : '#/hilfe'} aria-label="Hilfe"><${Symbol} name="hilfe" /></a>
    ${zahnrad && html`<a class="einstellungen" href="#/einrichtung" aria-label="Einstellungen"><${Symbol} name="zahnrad" /></a>`}
  </div>`;
}

export function Seitenkopf({ titel, bereich = '', zahnrad = true, children }) {
  return html`<div class="seitenkopf">
    ${titel && html`<h1>${titel}</h1>`}
    ${children}
    <span class="flex1"></span>
    <${KopfRechts} bereich=${bereich} zahnrad=${zahnrad} />
  </div>`;
}
