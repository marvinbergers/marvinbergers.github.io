import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { Foto } from './basis.js';

/** Fotos der Originalkarte; Antippen vergrößert, dann lässt sich das Bild verschieben. */
export function Karte({ rezept, zuerst = 'hinten' }) {
  const seiten = [['Vorderseite', rezept.karte_vorn], ['Rückseite', rezept.karte_hinten]].filter(([, p]) => p);
  const [seite, setSeite] = useState(zuerst === 'hinten' && rezept.karte_hinten ? seiten.length - 1 : 0);
  const [nah, setNah] = useState(false);
  if (!seiten.length) return '';
  const [name, pfad] = seiten[seite] ?? seiten[0];
  return html`<div class="karte">
    ${seiten.length > 1 && html`<div class="filterzeile">${seiten.map(([n], i) => html`<button type="button" class="filter" key=${n} aria-pressed=${i === seite ? 'true' : 'false'} onClick=${() => setSeite(i)}>${n}</button>`)}</div>`}
    <button type="button" class=${`karte-bild ${nah ? 'nah' : ''}`} aria-label=${`${name} ${nah ? 'verkleinern' : 'vergrößern'}`} onClick=${() => setNah(!nah)}>
      <${Foto} key=${pfad} rezept=${rezept} pfad=${pfad} /></button></div>`;
}
