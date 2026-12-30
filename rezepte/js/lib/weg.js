// Zurück wie in einer App: dorthin, wo man herkam, statt einen neuen Eintrag in den Verlauf zu legen.
// Jeder Eintrag merkt sich in history.state die Seite davor; so übersteht das auch ein Neuladen.
let vor = null; let ersetzt = false; let art = 'start';
const hash = (u) => u.replace(/^[^#]*/, '') || '#/';
if (globalThis.window?.history) {
  if (!history.state?.app) history.replaceState({ app: true, vor: null }, '');
  vor = history.state.vor;
  window.addEventListener('hashchange', (e) => {
    if (history.state?.app) art = 'zurueck';
    else { history.replaceState({ app: true, vor: ersetzt ? vor : hash(e.oldURL) }, ''); art = ersetzt ? 'bleib' : 'vor'; }
    ersetzt = false; vor = history.state.vor;
  });
}

/** Wie die aktuelle Seite erreicht wurde: 'start', 'vor', 'zurueck' oder 'bleib'. */
export const wegArt = () => art;
export function ersetze(ziel) { if (ziel === hash(location.href)) return; ersetzt = true; location.replace(ziel); }
/** Einen Schritt zurück; ohne Vorgänger (Seite direkt geöffnet) zum Ziel. */
export function zurueck(ziel) { if (vor) history.back(); else ersetze(ziel); }
/** Zu einer bestimmten Seite: zurück, wenn sie davor lag, sonst an die Stelle der jetzigen. */
export function zurueckNach(ziel) { if (vor && (vor === ziel || ziel.startsWith(`${vor}/`))) history.back(); else ersetze(ziel); }
