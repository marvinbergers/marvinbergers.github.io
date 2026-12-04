import { html } from '../vendor/htm.js';
import { useState, useEffect } from '../vendor/preact.js';
import { aktiviere, wartenderWorker, abonniere } from '../lib/update.js';

/** Streifen oben, sobald eine neue Version bereitliegt. */
export function UpdateHinweis() {
  const [worker, setWorker] = useState(wartenderWorker());
  useEffect(() => abonniere(setWorker), []);
  if (!worker) return null;
  return html`<button type="button" class="update-hinweis" onClick=${() => aktiviere(worker)}>Neue Version – tippen zum Aktualisieren</button>`;
}
