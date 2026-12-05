// Strich-Symbole für Leiste, Kopfzeile und Knöpfe (24er Raster, Linienstärke 2).
import { html } from '../vendor/htm.js';

const PFADE = {
  grundriss: html`<rect x="3" y="3" width="18" height="18" rx="2" /><path d="M3 12h10v9M13 3v5" />`,
  tagebuch: html`<path d="M5 4h11l3 3v13H5z" /><path d="M8 10h8M8 14h8M8 18h5" />`,
  eingang: html`<path d="M3 13l3-8h12l3 8v6H3z" /><path d="M3 13h5l1 2h6l1-2h5" />`,
  kosten: html`<path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />`,
  kamera: html`<path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="4" />`,
  filter: html`<path d="M4 6h16M7 12h10M10 18h4" />`,
  bestand: html`<path d="M12 3l9 5-9 5-9-5z" /><path d="M3 13l9 5 9-5" />`,
  hilfe: html`<circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7" /><circle cx="12" cy="17" r=".6" fill="currentColor" />`,
  zahnrad: html`<path d="M10.3 3h3.4l.5 2.4 1.9 1.1 2.3-.8 1.7 2.9-1.8 1.6v2.2l1.8 1.6-1.7 2.9-2.3-.8-1.9 1.1-.5 2.4h-3.4l-.5-2.4-1.9-1.1-2.3.8-1.7-2.9 1.8-1.6v-2.2L3.9 8.6l1.7-2.9 2.3.8 1.9-1.1z" /><circle cx="12" cy="12" r="3" />`,
  zurueck: html`<path d="M15 5l-7 7 7 7" />`,
};

export function Symbol({ name, size = 22 }) {
  return html`<svg class="symbol" aria-hidden="true" width=${size} height=${size} viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PFADE[name]}</svg>`;
}
