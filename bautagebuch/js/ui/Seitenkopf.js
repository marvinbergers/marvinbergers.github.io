// Kopfzeilen: schweben über dem Inhalt. Großer Titel, der beim Scrollen klein wird (Klasse „gescrollt“ an <html>, siehe main.js).
import { html } from '../vendor/htm.js';
import { Symbol } from './symbole.js';

/** Rechte Pille: „?“ (Hilfe, mit Bereich der Seite) und Zahnrad (Einstellungen). */
export function KopfRechts({ bereich = '', zahnrad = true }) {
  return html`<div class="pille werkzeuge kopf-rechts">
    <a class="hilfe-knopf" href=${bereich ? `#/hilfe?bereich=${bereich}` : '#/hilfe'} aria-label="Hilfe"><${Symbol} name="hilfe" /></a>
    ${zahnrad && html`<a class="einstellungen" href="#/einrichtung" aria-label="Einstellungen"><${Symbol} name="zahnrad" /></a>`}
  </div>`;
}

/** Hauptseiten: Titel steht in der Kopfzeile. */
export function Seitenkopf({ titel, bereich = '', zahnrad = true, children }) {
  return html`<div class="seitenkopf">
    ${titel && html`<h1>${titel}</h1>`}
    ${children}
    <span class="flex1"></span>
    <${KopfRechts} bereich=${bereich} zahnrad=${zahnrad} />
  </div>`;
}

/** Unterseiten: runder Zurück-Knopf links, großer Titel darunter; beim Scrollen steht er klein in der Mitte.
 *  zurueck = Name der Seite davor, href oder onZurueck = Ziel. children stehen rechts. */
export function UnterKopf({ titel, zurueck, href = null, onZurueck = null, klasse = 'e-seitentitel', children }) {
  const name = zurueck ? `Zurück zu ${zurueck}` : 'Zurück';
  const pfeil = html`<${Symbol} name="zurueck" />`;
  return html`<div class="seitenkopf unter-kopf">
      ${href ? html`<a class="pille zurueck rund" href=${href} aria-label=${name}>${pfeil}</a>`
        : html`<button type="button" class="pille zurueck rund" aria-label=${name} onClick=${onZurueck}>${pfeil}</button>`}
      <span class="klein-titel" aria-hidden="true">${titel}</span>
      <span class="flex1"></span>
      ${children}
    </div>
    <h1 class=${klasse}>${titel}</h1>`;
}
