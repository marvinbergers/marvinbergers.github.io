import { html } from '../vendor/htm.js';
import { melde, useStore, versuche } from './basis.js';
import { Kopf, Zeile } from './Rahmen.js';

const alsApp = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

export function Mehr({ abmelden }) {
  const store = useStore();
  const weg = store.geloeschte();
  const offen = store.zuPruefen().length;
  return html`<main class="seite mehr"><${Kopf} titel="Mehr" /><h1 class="neben-kopf">Mehr</h1>
    <ul class="gruppe">
      ${offen > 0 && html`<${Zeile} sym="haken" titel="Zu prüfen" text=${offen === 1 ? '1 Rezept wartet' : `${offen} Rezepte warten`} href="#/pruefen" />`}
      <${Zeile} sym="kamera" titel="Karten einlesen" text="HelloFresh-Karten, auch viele auf einmal" href="#/karten" />
      <${Zeile} sym="link" titel="Von einer Webseite holen" text="Link oder Rezepttext einfügen" href="#/link" /></ul>
    <h2>Gelöschte Rezepte</h2>
    ${weg.length ? html`<ul class="gruppe">${weg.map((r) => html`<li class="ruhe" key=${r.id}><span class="zeilen-text">${r.titel}</span>
        <button type="button" class="knopf still" onClick=${() => versuche(store.papierkorb(r.id, false).then(() => melde('Wiederhergestellt')), 'Wiederherstellen')}>Wiederherstellen</button></li>`)}</ul>`
      : html`<p class="still-text">Hier liegen gelöschte Rezepte, bis ihr sie zurückholt.</p>`}
    ${!alsApp() && html`<h2>Auf den Home-Bildschirm</h2><p class="still-text">In Safari öffnen, auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen. Dort einmal anmelden.</p>`}
    ${store.daten.nutzer.length > 0 && html`<h2>Zugriff</h2><p class="still-text">${store.daten.nutzer.join(' und ')}</p>`}
    ${abmelden && html`<button type="button" class="knopf still breit" onClick=${abmelden}>Abmelden</button>`}</main>`;
}
