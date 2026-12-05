// Rückfrage in der Bildschirmmitte, z. B. vor dem Löschen. Tipp daneben oder Escape = Abbrechen.
import { html } from '../vendor/htm.js';
import { useEffect } from '../vendor/preact.js';

export function Bestaetigung({ titel, text = '', ja = 'Löschen', gefahr = true, onJa, onAbbrechen }) {
  useEffect(() => {
    const taste = (e) => { if (e.key === 'Escape') onAbbrechen(); };
    document.addEventListener('keydown', taste);
    return () => document.removeEventListener('keydown', taste);
  }, [onAbbrechen]);
  return html`<div class="bestaetigung-hintergrund" onClick=${onAbbrechen}>
    <div class="bestaetigung karte" role="alertdialog" aria-label=${titel} onClick=${(e) => e.stopPropagation()}>
      <b>${titel}</b>
      ${text && html`<p>${text}</p>`}
      <div class="bestaetigung-knoepfe">
        <button type="button" onClick=${onAbbrechen}>Abbrechen</button>
        <button type="button" class=${gefahr ? 'gefahr' : 'primaer'} onClick=${onJa}>${ja}</button>
      </div>
    </div>
  </div>`;
}
