import { html } from '../vendor/htm.js';

export function SyncBadge({ count, fehler = null }) {
  if (!count) return null;
  return html`<div class="syncbadge" role="status">⇅ ${count} warten auf Upload
    ${fehler && html`<div class="syncfehler">${fehler}</div>`}</div>`;
}
