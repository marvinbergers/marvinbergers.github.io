// Seite „Hilfe“ (#/hilfe, optional ?bereich=…): Suchfeld oben, Überschriften gruppiert nach Bereich, Text per Tipp aufklappbar.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { BEREICHE, sucheHilfe } from '../lib/hilfe.js';

const bereichAusHash = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('bereich');

/** Zurück zur Seite, von der die Hilfe geöffnet wurde (die Shell merkt sie sich); sonst zum Grundriss. */
function zurueck() {
  let vorher = null;
  try { vorher = sessionStorage.getItem('bautagebuch-vorher'); } catch { /* privat */ }
  location.replace(vorher || '#/grundriss'); // ersetzen: die Zurück-Taste springt nicht wieder in die Hilfe
}

export function Hilfe() {
  const [q, setQ] = useState('');
  const vorn = bereichAusHash();
  const reihenfolge = [...BEREICHE].sort((a, b) => (b.key === vorn) - (a.key === vorn));
  const treffer = sucheHilfe(q);
  const suche = q.trim() !== ''; // Bei einer Suche Treffer aufgeklappt, sonst nur die Überschriften.
  return html`<div class="hilfe">
    <div class="seitenkopf"><button type="button" class="pille zurueck" onClick=${zurueck}>‹ Zurück</button></div>
    <h1 class="e-seitentitel">Hilfe</h1>
    <input type="search" name="hilfe-suche" class="h-suche" placeholder="Suchen, zum Beispiel „Beleg“" value=${q}
      onInput=${(e) => setQ(e.target.value)} aria-label="Hilfe durchsuchen" />
    ${treffer.length === 0 && html`<p class="leer">Nichts gefunden.</p>`}
    ${reihenfolge.map((b) => {
      const liste = treffer.filter((h) => h.bereich === b.key);
      return liste.length > 0 && html`<section class="h-gruppe" key=${b.key}><h2>${b.titel}</h2>
        ${liste.map((h) => html`<details class="karte h-eintrag" open=${suche} key=${h.titel}>
          <summary>${h.titel}</summary><p>${h.text}</p></details>`)}</section>`;
    })}
  </div>`;
}
