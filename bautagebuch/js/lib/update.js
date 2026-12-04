// Neue App-Version: Der Service Worker wartet, bis man in der App auf den Hinweis tippt.

/** Meldet einen wartenden Worker – sofort oder sobald ein Update fertig installiert ist.
 *  Ohne Controller (allererste Installation) gibt es nichts zu aktualisieren. */
export function beobachteUpdates(registration, onWartet, container = globalThis.navigator?.serviceWorker) {
  if (!container?.controller) return;
  if (registration.waiting) onWartet(registration.waiting);
  registration.addEventListener('updatefound', () => {
    const neu = registration.installing;
    neu?.addEventListener('statechange', () => {
      if (neu.state === 'installed' && container.controller) onWartet(neu);
    });
  });
}

/** Aktiviert den wartenden Worker und lädt die Seite neu, sobald er übernommen hat. */
export function aktiviere(worker, { container = globalThis.navigator?.serviceWorker, neuLaden = () => location.reload() } = {}) {
  let einmal = false;
  container?.addEventListener('controllerchange', () => { if (!einmal) { einmal = true; neuLaden(); } });
  worker.postMessage({ typ: 'aktivieren' });
}

// Kleiner Zustand für die Oberfläche: welcher Worker wartet.
let wartend = null;
const hoerer = new Set();
export function meldeWartend(worker) { wartend = worker; hoerer.forEach((f) => f(worker)); }
export function wartenderWorker() { return wartend; }
export function abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); }
