import { html } from '../vendor/htm.js';
import { useEffect, useState } from '../vendor/preact.js';
import { bringLink, einkauf, einkaufPortionen, einkaufTitel, leseWahl } from '../lib/bring.js';
import { Regler, useStore } from './basis.js';
import { Kopf } from './Rahmen.js';

/** Zutaten ansehen, abwählen und an Bring geben. */
export function Einkauf({ auswahl, ausWoche }) {
  const store = useStore();
  const [wahl, setWahl] = useState(() => leseWahl(auswahl));
  const [anders, setAnders] = useState({}); // vom Üblichen abweichende Häkchen
  const [stand, setStand] = useState({});
  const [versuch, setVersuch] = useState(0);
  const liste = wahl.flatMap(({ id, portionen }, nr) => { const rezept = store.rezept(id); return rezept ? [{ rezept, portionen, nr }] : []; }); // im Wochenplan kann ein Gericht zweimal stehen
  const posten = einkauf(liste);
  const an = (p) => anders[p.id] ?? !p.vorrat;
  const texte = posten.filter(an).map((p) => p.bring);
  const inhalt = JSON.stringify([liste.length ? einkaufTitel(liste) : '', liste.length ? einkaufPortionen(liste) : 1, texte]);

  // Die Freigabe entsteht vorab: Nur ein echter Link öffnet auf dem iPhone sicher die Bring-App.
  useEffect(() => {
    if (!texte.length) return undefined;
    let da = true;
    const [titel, portionen, zutaten] = JSON.parse(inhalt);
    const uhr = setTimeout(() => store.bringFreigabe({ titel, portionen, zutaten })
      .then((seite) => da && setStand({ inhalt, link: seite && bringLink(seite, portionen), vorschau: !seite }), () => da && setStand({ inhalt, fehler: true })), 500);
    return () => { da = false; clearTimeout(uhr); };
  }, [inhalt, versuch]);

  if (!liste.length) return html`<main class="seite nichts"><p>Hier ist kein Rezept ausgewählt.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;
  const fertig = stand.inhalt === inhalt ? stand : {};
  const Posten = ({ p }) => html`<li><label><input type="checkbox" checked=${an(p)} onChange=${(e) => setAnders({ ...anders, [p.id]: e.target.checked })} />
    <span>${p.text}${liste.length > 1 && html`<small>${p.aus.join(', ')}</small>`}</span></label></li>`;
  const vorrat = posten.filter((p) => p.vorrat);
  return html`<main class="seite tief einkauf">
    <${Kopf} titel="Einkaufen" zurueck=${ausWoche ? '#/woche' : liste.length === 1 ? `#/rezept/${liste[0].rezept.id}` : '#/'} />
    <h1>Einkaufen</h1>
    <ul class="einkauf-rezepte">${liste.map(({ rezept, portionen, nr }) => html`<li key=${nr}><h2>${rezept.titel}</h2>
      <${Regler} portionen=${portionen} setze=${(n) => setWahl(wahl.map((w, i) => (i === nr ? { ...w, portionen: n } : w)))} /></li>`)}</ul>
    <h2>Zutaten</h2><ul class="haken">${posten.filter((p) => !p.vorrat).map((p) => html`<${Posten} key=${p.id} p=${p} />`)}</ul>
    ${vorrat.length > 0 && html`<h2>Aus dem Vorrat</h2><p class="still-text">Hake an, was fehlt.</p><ul class="haken">${vorrat.map((p) => html`<${Posten} key=${p.id} p=${p} />`)}</ul>`}
    <div class="aktion">${!texte.length ? html`<span class="knopf still">Nichts ausgewählt</span>`
      : fertig.link ? html`<a class="knopf" href=${fertig.link}>${texte.length === 1 ? '1 Zutat' : `${texte.length} Zutaten`} in Bring</a>`
        : fertig.vorschau ? html`<span class="knopf still">Bring geht in der Vorschau nicht</span>`
          : fertig.fehler ? html`<button type="button" class="knopf" onClick=${() => { setStand({}); setVersuch(versuch + 1); }}>Keine Verbindung. Noch einmal versuchen</button>`
            : html`<span class="knopf still" role="status">Wird vorbereitet …</span>`}</div>
  </main>`;
}
