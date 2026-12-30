import { html } from '../vendor/htm.js';
import { useEffect, useState } from '../vendor/preact.js';
import { Foto, Symbol, useStore } from './basis.js';
import { Kopf } from './Rahmen.js';

const STAND = { bereit: 'wartet', liest: 'wird gelesen …', fertig: 'gelesen' };
const anzahl = (n) => (n === 1 ? '1 Karte' : `${n} Karten`);

function Vorschau({ datei }) {
  const [url] = useState(() => URL.createObjectURL(datei));
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return html`<img src=${url} alt=${datei.name} loading="lazy" />`;
}

export function Import({ imp }) {
  const store = useStore();
  const [, neu] = useState(0);
  const [ordnet, setOrdnet] = useState(false);
  useEffect(() => imp.abonniere(() => neu((n) => n + 1)), [imp]);
  const waehle = async (e) => {
    const dateien = [...e.target.files]; e.target.value = '';
    if (!dateien.length) return;
    setOrdnet(true);
    try { await imp.waehle(dateien); } finally { setOrdnet(false); }
  };
  const k = imp.karten;
  const offen = k.filter((x) => x.stand === 'bereit').length;
  const fertig = k.filter((x) => x.stand === 'fertig').length;
  const unsicher = k.some((x) => !x.sicher && x.stand === 'bereit');
  const zuPruefen = store.zuPruefen().length;

  return html`<main class="seite tief karten"><${Kopf} titel="HelloFresh-Karten" zurueck="#/mehr" /><h1>HelloFresh-Karten</h1>
    <p class="still-text">Wähle Vorder- und Rückseiten, gern alle auf einmal. Die App liest sie und legt sie unter „Zu prüfen“ ab.</p>
    <div class="reihe"><label class=${`knopf ${k.length ? 'still' : ''} datei`}>${ordnet ? 'Fotos werden geordnet …' : k.length ? 'Weitere Fotos wählen' : 'Fotos wählen'}
        <input type="file" accept="image/*" multiple disabled=${ordnet || imp.laeuft} onChange=${waehle} /></label>
      ${offen > 0 && !imp.laeuft && html`<button type="button" class="knopf" onClick=${imp.starte}>${anzahl(offen)} lesen</button>`}</div>
    ${imp.laeuft && html`<p class="hinweis" role="status">${fertig} von ${anzahl(k.filter((x) => x.stand !== 'vorhanden').length)} gelesen. Lass die App dabei offen. Was gelesen ist, bleibt gespeichert.</p>`}
    ${unsicher && !imp.laeuft && html`<p class="hinweis">Bei Karten ohne Namen zählt die Reihenfolge: Je zwei Fotos ergeben eine Karte. Passt ein Paar nicht, entferne es und wähle die beiden Fotos einzeln.</p>`}
    ${k.length > 0 && html`<ul class="gruppe karten-liste">${k.map((x) => html`<li key=${x.id}>
      <div>${!x.sicher && x.fotos.length > 0 && html`<div class="paar">${x.fotos.map((d) => html`<${Vorschau} key=${d.name} datei=${d} />`)}</div>`}
        <span>${x.name || 'Karte ohne Namen'}</span>
        <small class=${x.stand === 'fehler' ? 'rot' : ''}>${x.stand === 'vorhanden' ? 'schon in der Sammlung' : x.stand === 'fehler' ? x.fehler
          : `${STAND[x.stand]}${x.stand === 'bereit' && x.fotos.length === 1 ? ', nur ein Foto' : ''}`}</small></div>
      ${x.stand === 'fehler' ? html`<div class="reihe eng"><button type="button" class="knopf still" onClick=${() => imp.nochmal(x)}>Noch einmal</button>
          <button type="button" class="text-knopf" onClick=${() => imp.nochmal(x, true)}>Nur Fotos speichern</button></div>`
        : x.stand === 'vorhanden' ? html`<button type="button" class="knopf still" onClick=${() => imp.nochmal(x)}>Trotzdem lesen</button>`
        : x.stand === 'bereit' && !imp.laeuft ? html`<button type="button" class="rund" aria-label=${`${x.name || 'Karte ohne Namen'} entfernen`} onClick=${() => imp.entferne(x)}><${Symbol} name="zu" /></button>` : ''}</li>`)}</ul>`}
    ${zuPruefen > 0 && html`<a class="knopf unten" href="#/pruefen">${anzahl(zuPruefen)} prüfen</a>`}
  </main>`;
}

export function Pruefen() {
  const store = useStore();
  const liste = store.zuPruefen();
  if (!liste.length) return html`<main class="seite nichts"><h1>Alles geprüft</h1><p>Neue Rezepte erscheinen hier nach dem Import.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;
  return html`<main class="seite tief karten"><${Kopf} titel="Zu prüfen" zurueck="#/" /><h1>Zu prüfen</h1>
    <p class="still-text">Vergleicht die gelesenen Angaben kurz mit dem Original. Danach steht das Rezept in der Sammlung.</p>
    <ul class="gruppe pruef-liste">${liste.map((r) => html`<li key=${r.id}><a href=${`#/rezept/${r.id}/bearbeiten`}>
      <${Foto} rezept=${r} pfad=${r.bild && r.bild.replace(/\.jpg$/, '-k.jpg')} /><div><span>${r.titel}</span>
      <small>${r.hinweise?.length ? `${r.hinweise.length} ${r.hinweise.length === 1 ? 'Stelle' : 'Stellen'} ansehen` : 'nichts aufgefallen'}</small></div></a></li>`)}</ul></main>`;
}
