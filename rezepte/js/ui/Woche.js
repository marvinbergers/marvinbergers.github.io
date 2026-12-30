import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { kachel } from '../lib/bild.js';
import { wahlAdresse } from '../lib/bring.js';
import { dauerText, filtere } from '../lib/suche.js';
import { datumKurz, heute, montag, plus, tagName, woche, wochenName } from '../lib/woche.js';
import { Foto, Regler, Symbol, melde, useStore, versuche } from './basis.js';

let gemerkt = null; // angesehene Woche; null: die laufende
export const vergissWoche = () => { gemerkt = null; };

export function Woche() {
  const store = useStore();
  const [mo, setMoRoh] = useState(gemerkt ?? montag(heute()));
  const setMo = (m) => { gemerkt = m === montag(heute()) ? null : m; setMoRoh(m); };
  const jetzt = heute();
  const tage = woche(mo).map((tag) => ({ tag, gerichte: store.plan(tag) }));
  // Vergangenes ist gegessen und muss nicht mehr eingekauft werden.
  const einkauf = tage.filter((t) => t.tag >= jetzt).flatMap((t) => t.gerichte);
  const weg = (g) => versuche(store.planWeg(g.id).then(() => melde(`${g.rezept.titel} entfernt`,
    { text: 'Rückgängig', tun: () => versuche(store.einplanen(g.datum, g.rezept.id, g.portionen), 'Wiederherstellen') })), 'Entfernen');
  return html`<main class="seite woche">
    <div class="kopfzeile"><h1>${wochenName(mo)}</h1><div class="reihe eng">
      <button type="button" class="rund" aria-label="Woche davor" onClick=${() => setMo(plus(mo, -7))}><${Symbol} name="zurueck" /></button>
      <button type="button" class="rund" aria-label="Woche danach" onClick=${() => setMo(plus(mo, 7))}><${Symbol} name="vor" /></button></div></div>
    ${tage.map(({ tag, gerichte }) => html`<section key=${tag} class=${`tag ${tag < jetzt ? 'vorbei' : ''} ${tag === jetzt ? 'heute' : ''}`}>
      <div class="kopfzeile"><h2>${tagName(tag)} <small>${datumKurz(tag)}</small></h2>
        <a class="rund" href=${`#/woche/${tag}`} aria-label=${`Gericht für ${tagName(tag)}, ${datumKurz(tag)} wählen`}><${Symbol} name="neu" /></a></div>
      ${gerichte.map((g) => html`<div class="gericht" key=${g.id}>
        <a href=${`#/rezept/${g.rezept.id}/${g.portionen}`} tabindex="-1" aria-hidden="true"><${Foto} rezept=${g.rezept} pfad=${g.rezept.bild && kachel(g.rezept.bild)} /></a>
        <div><a class="gericht-name" href=${`#/rezept/${g.rezept.id}/${g.portionen}`}>${g.rezept.titel}</a>
          <${Regler} portionen=${g.portionen} setze=${(n) => versuche(store.planPortionen(g.id, n), 'Speichern')} /></div>
        <button type="button" class="rund" aria-label=${`${g.rezept.titel} entfernen`} onClick=${() => weg(g)}><${Symbol} name="zu" /></button></div>`)}
    </section>`)}
    ${einkauf.length > 0 && html`<div class="aktion"><a class="knopf" href=${`${wahlAdresse(einkauf)}/woche`}>${einkauf.length === 1 ? '1 Gericht' : `${einkauf.length} Gerichte`} einkaufen</a></div>`}
  </main>`;
}

/** Gericht für einen Tag aussuchen. */
export function Aussuchen({ tag }) {
  const store = useStore();
  const [text, setText] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const favoriten = new Set(store.aktive().filter((r) => store.meine(r.id)?.favorit).map((r) => r.id));
  const treffer = filtere(store.aktive(), { text }).sort((a, b) => favoriten.has(b.id) - favoriten.has(a.id));
  const nimm = async (r) => {
    if (laeuft) return;
    setLaeuft(true);
    await versuche(store.einplanen(tag, r.id, r.portionen).then(() => { location.hash = '#/woche'; }), 'Einplanen');
    setLaeuft(false);
  };
  return html`<main class="seite aussuchen">
    <a class="zurueck" href="#/woche"><${Symbol} name="zurueck" />Zurück</a>
    <h1>${tagName(tag)}, ${datumKurz(tag)}</h1>
    <label class="suche"><${Symbol} name="suche" /><input type="search" placeholder="Gericht oder Zutat" aria-label="Gericht oder Zutat suchen" value=${text} onInput=${(e) => setText(e.target.value)} /></label>
    ${treffer.length ? html`<ul class="pruef-liste zeilen">${treffer.map((r) => html`<li key=${r.id}><button type="button" onClick=${() => nimm(r)}>
      <${Foto} rezept=${r} pfad=${r.bild && kachel(r.bild)} /><div>${r.titel}${r.dauer_min ? html`<small>${dauerText(r.dauer_min)}</small>` : ''}</div></button></li>`)}</ul>`
      : html`<p class="still-text">Kein Rezept passt dazu.</p>`}
  </main>`;
}

/** Im Rezept: einen der nächsten 14 Tage antippen. */
export function Einplanen({ rezept, portionen }) {
  const store = useStore();
  const [offen, setOffen] = useState(false);
  const jetzt = heute();
  const nimm = (tag) => { setOffen(false);
    versuche(store.einplanen(tag, rezept.id, portionen).then((p) => melde(`Eingeplant: ${tagName(tag)}, ${datumKurz(tag)}`,
      { text: 'Rückgängig', tun: () => versuche(store.planWeg(p.id), 'Entfernen') })), 'Einplanen'); };
  return html`<div class="einplanen"><button type="button" class="text-knopf" aria-expanded=${offen ? 'true' : 'false'} onClick=${() => setOffen(!offen)}>In den Wochenplan</button>
    ${offen && html`<div class="filterzeile">${woche(jetzt).concat(woche(plus(jetzt, 7))).map((tag) => html`<button type="button" class="filter" key=${tag} onClick=${() => nimm(tag)}>${tagName(tag)}<small>${datumKurz(tag)}</small></button>`)}</div>`}</div>`;
}
