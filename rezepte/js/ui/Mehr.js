import { html } from '../vendor/htm.js';
import { melde, useStore, versuche } from './basis.js';

export function Mehr({ abmelden }) {
  const store = useStore();
  const weg = store.geloeschte();
  return html`<main class="seite mehr"><h1>Mehr</h1>
    <section><h2>HelloFresh-Karten</h2><p>Fotos eurer Rezeptkarten einlesen, auch viele auf einmal.</p><a class="knopf still" href="#/karten">Karten einlesen</a></section>
    <section><h2>Gelöschte Rezepte</h2>
      ${weg.length ? html`<ul class="zeilen">${weg.map((r) => html`<li key=${r.id}><span>${r.titel}</span>
        <button type="button" class="knopf still" onClick=${() => versuche(store.papierkorb(r.id, false).then(() => melde('Wiederhergestellt')), 'Wiederherstellen')}>Wiederherstellen</button></li>`)}</ul>`
        : html`<p class="still-text">Hier liegen gelöschte Rezepte, bis ihr sie zurückholt.</p>`}</section>
    <section><h2>Auf den Home-Bildschirm</h2><p>In Safari öffnen, auf „Teilen“ tippen und „Zum Home-Bildschirm“ wählen. Dort einmal anmelden.</p></section>
    ${store.daten.nutzer.length > 0 && html`<section><h2>Zugriff</h2><p>${store.daten.nutzer.join(' und ')}</p></section>`}
    ${abmelden && html`<button type="button" class="knopf still" onClick=${abmelden}>Abmelden</button>`}</main>`;
}
