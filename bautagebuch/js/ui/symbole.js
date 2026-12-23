// Strich-Symbole für Leiste, Kopfzeile und Knöpfe (24er Raster, Linienstärke 2).
import { html } from '../vendor/htm.js';

const PFADE = {
  grundriss: html`<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h10v9M13 3v5" />`,
  tagebuch: html`<path d="M5 4h11l3 3v13H5z" /><path d="M8 10h8M8 14h8M8 18h5" />`,
  eingang: html`<path d="M3 13l3-8h12l3 8v6H3z" /><path d="M3 13h5l1 2h6l1-2h5" />`,
  gewerke: html`<path d="M3 5h8M7 12h10M12 19h9" stroke-width="3" stroke-linecap="round" />`,
  kosten: html`<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />`,
  kamera: html`<path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="4" />`,
  filter: html`<path d="M4 6h16M7 12h10M10 18h4" />`,
  bestand: html`<path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" />`,
  hilfe: html`<circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7" /><circle cx="12" cy="17" r=".6" fill="currentColor" />`,
  zahnrad: html`<path d="M10.3 3h3.4l.5 2.4 1.9 1.1 2.3-.8 1.7 2.9-1.8 1.6v2.2l1.8 1.6-1.7 2.9-2.3-.8-1.9 1.1-.5 2.4h-3.4l-.5-2.4-1.9-1.1-2.3.8-1.7-2.9 1.8-1.6v-2.2L3.9 8.6l1.7-2.9 2.3.8 1.9-1.1z" /><circle cx="12" cy="12" r="3" />`,
  zu: html`<path d="M6 6l12 12M18 6L6 18" />`,
  beleg: html`<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" />`,
  wolke: html`<path d="M7 18a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.5 1.6A3.8 3.8 0 0 1 17.500 18z" />`,
  zurueck: html`<path d="M15 5l-7 7 7 7" />`,
  standort: html`<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" />`,
  werkzeug: html`<path d="M14.5 6.5a4 4 0 0 0 5 5L12 19a2.1 2.1 0 0 1-3-3l7.5-7.5a4 4 0 0 0-2-2z" /><path d="M14.5 6.5l2-2" />`,
  phasen: html`<path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" />`,
  personen: html`<circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5a6.5 6.5 0 0 1 3 5.5" />`,
  checkliste: html`<path d="M4 6l2 2 3-3M4 13l2 2 3-3" /><path d="M12 7h8M12 14h8M4 20h16" />`,
  dokument: html`<path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 13h6M9 17h6" />`,
  archiv: html`<path d="M3 5h18v4H3z" /><path d="M5 9v11h14V9M10 13h4" />`,
  importieren: html`<path d="M12 3v11M7.5 9.5L12 14l4.5-4.5" /><path d="M4 15v5h16v-5" />`,
  papierkorb: html`<path d="M4 7h16M10 3h4M6 7l1 14h10l1-14" /><path d="M10 11v6M14 11v6" />`,
};

export function Symbol({ name, size = 22 }) {
  return html`<svg class="symbol" aria-hidden="true" width=${size} height=${size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PFADE[name]}</svg>`;
}
