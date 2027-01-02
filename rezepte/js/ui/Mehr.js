import { html } from '../vendor/htm.js';
import { Symbol, melde, useHoerer, useStore, versuche } from './basis.js';
import { Kopf, Zeile } from './Rahmen.js';

const alsApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

function Status({ sym, titel, text, knopf, klick, gesperrt }) {
  return html`<li class="ruhe"><span class="zeilen-sym"><${Symbol} name=${sym} /></span><span class="zeilen-text">${titel}<small aria-live="polite">${text}</small></span>
    ${knopf && html`<button type="button" class="knopf still" disabled=${gesperrt} onClick=${klick}>${knopf}</button>`}</li>`;
}

function Vorrat({ vorrat }) {
  const { an, laeuft, gestoert, gesamt, fertig } = useHoerer(vorrat).stand;
  const alle = fertig === gesamt; const zahl = `${fertig} von ${gesamt} Rezeptfotos`;
  const text = fertig == null ? 'Rezepttexte sind immer dabei.' : !gesamt ? 'Noch keine Fotos vorhanden.' : alle ? 'Alle Rezepte mit Fotos sind auf diesem Gerät.'
    : an && laeuft ? `${zahl} geladen …` : gestoert ? `${zahl} geladen. Es geht weiter, sobald Internet da ist.` : `${zahl} sind auf diesem Gerät. Am besten im WLAN laden.`;
  return html`<${Status} sym="laden" titel="Ohne Internet" text=${text} knopf=${gesamt > 0 && fertig != null && (!an || (!alle && !laeuft)) && 'Fotos laden'} klick=${() => vorrat.lade()} />`;
}

/** Einschalten muss direkt beim Tippen passieren, sonst fragt das iPhone nicht nach der Erlaubnis. */
export const klingelAn = (klingel) => klingel.einschalten().then((ja) => melde(ja ? 'Timer melden sich jetzt auch bei gesperrtem Handy' : 'Ohne deine Erlaubnis klingelt der Timer nur in der App'),
  () => melde('Das Einschalten hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.'));

function Klingel({ klingel }) {
  const { stand } = useHoerer(klingel);
  const text = { an: 'Meldet sich auch bei gesperrtem Handy, auf etwa 10 Sekunden genau.', aus: 'Klingelt nur, solange die App offen ist.',
    verboten: 'Mitteilungen sind für diese App gesperrt. Erlaube sie in den Einstellungen deines Handys.', fehlt: 'Geht erst, wenn die App auf dem Home-Bildschirm liegt.' }[stand];
  return html`<${Status} sym="glocke" titel="Timer" text=${text} knopf=${{ an: 'Ausschalten', aus: 'Einschalten' }[stand]} klick=${() => (stand === 'an' ? klingel.ausschalten() : klingelAn(klingel))} />`;
}

export function Mehr({ abmelden }) {
  const store = useStore();
  const weg = store.geloeschte();
  const offen = store.zuPruefen().length;
  return html`<main class="seite mehr"><${Kopf} titel="Mehr" /><h1 class="neben-kopf">Mehr</h1>
    <ul class="gruppe">
      ${offen > 0 && html`<${Zeile} sym="haken" titel="Zu prüfen" text=${offen === 1 ? '1 Rezept wartet' : `${offen} Rezepte warten`} href="#/pruefen" />`}
      <${Zeile} sym="kamera" titel="Karten einlesen" text="HelloFresh-Karten, auch viele auf einmal" href="#/karten" />
      <${Zeile} sym="link" titel="Von einer Webseite holen" text="Link oder Rezepttext einfügen" href="#/link" /></ul>
    ${store.vorrat && html`<h2>Auf diesem Gerät</h2><ul class="gruppe"><${Vorrat} vorrat=${store.vorrat} /><${Klingel} klingel=${store.klingel} /></ul>`}
    <h2>Gelöschte Rezepte</h2>
    ${weg.length ? html`<ul class="gruppe">${weg.map((r) => html`<li class="ruhe" key=${r.id}><span class="zeilen-text">${r.titel}</span>
        <button type="button" class="knopf still" onClick=${() => versuche(store.papierkorb(r.id, false).then(() => melde('Wiederhergestellt')), 'Wiederherstellen')}>Wiederherstellen</button></li>`)}</ul>`
      : html`<p class="still-text">Hier liegen gelöschte Rezepte, bis ihr sie zurückholt.</p>`}
    ${!alsApp() && html`<h2>Auf den Home-Bildschirm</h2><p class="still-text">In Safari öffnen, auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen. Dort einmal anmelden.</p>`}
    ${store.daten.nutzer.length > 0 && html`<h2>Zugriff</h2><p class="still-text">${store.daten.nutzer.join(' und ')}</p>`}
    ${abmelden && html`<button type="button" class="knopf still breit" onClick=${abmelden}>Abmelden</button>`}</main>`;
}
