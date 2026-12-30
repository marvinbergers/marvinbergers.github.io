import { html } from '../vendor/htm.js';
import { useLayoutEffect, useState } from '../vendor/preact.js';
import { kachel } from '../lib/bild.js';
import { wahlAdresse } from '../lib/bring.js';
import { dauerText, filtere, schlagworte } from '../lib/suche.js';
import { Foto, Symbol, useStore } from './basis.js';
import { Zeile } from './Rahmen.js';

// Bleibt beim Wechsel in ein Rezept und zurück erhalten.
let gemerkt = { filter: { text: '' }, y: 0, wahl: null };
export const vergissListe = () => { gemerkt = { filter: { text: '' }, y: 0, wahl: null }; };

export function Liste() {
  const store = useStore();
  const [filter, setFilterRoh] = useState(gemerkt.filter);
  const setFilter = (teil) => { const f = { ...filter, ...teil }; gemerkt.filter = f; setFilterRoh(f); };
  useLayoutEffect(() => {
    window.scrollTo(0, gemerkt.y);
    const merke = () => { gemerkt.y = window.scrollY; };
    window.addEventListener('scroll', merke, { passive: true });
    return () => window.removeEventListener('scroll', merke);
  }, []);
  const [wahl, setWahlRoh] = useState(gemerkt.wahl); // null: keine Auswahl, sonst Rezept-IDs für den Einkauf
  const setWahl = (w) => { gemerkt.wahl = w; setWahlRoh(w); };
  const alle = store.aktive();
  const favoriten = new Set(alle.filter((r) => store.meine(r.id)?.favorit).map((r) => r.id));
  const treffer = filtere(alle, filter, favoriten);
  const aktiv = filter.text || filter.favorit || filter.schnell || filter.schlagwort;
  const Knopf = ({ an, klick, children }) => html`<button type="button" class="filter" aria-pressed=${an ? 'true' : 'false'} onClick=${klick}>${children}</button>`;

  const gewaehlt = (wahl ?? []).flatMap((id) => { const rezept = alle.find((r) => r.id === id); return rezept ? [{ rezept, portionen: rezept.portionen }] : []; });
  const offen = store.zuPruefen().length;
  const Offen = offen > 0 && html`<a class="offen" href="#/pruefen">${offen === 1 ? '1 Rezept wartet' : `${offen} Rezepte warten`} aufs Prüfen</a>`;

  if (!alle.length) return html`<main class="seite leer">
    <div class="foto tuch tuch-0 leer-tuch"></div>
    <h1>Was kocht ihr gern?</h1>${Offen}
    <p>Legt euer erstes Rezept an. Zutaten und Schritte könnt ihr auch als Text einfügen.</p>
    <ul class="gruppe"><${Zeile} sym="kamera" titel="HelloFresh-Karten einlesen" href="#/karten" /><${Zeile} sym="link" titel="Von einer Webseite holen" href="#/link" />
      <${Zeile} sym="stift" titel="Selbst eintragen" href="#/neu" /></ul></main>`;

  return html`<main class="seite oben">
    <div class="kopfzeile"><h1>Rezepte</h1><button type="button" class=${`knopf ${wahl ? '' : 'still'}`} onClick=${() => setWahl(wahl ? null : [])}>${wahl ? 'Fertig' : 'Einkaufen'}</button></div>
    ${wahl ? html`<p class="still-text">Tippe an, was ihr kochen wollt.</p>` : Offen}
    <div class="such-platz"><label class="suche"><${Symbol} name="suche" /><input type="search" placeholder="Gericht oder Zutat" aria-label="Gericht oder Zutat suchen"
      value=${filter.text} onInput=${(e) => setFilter({ text: e.target.value })} /></label></div>
    <div class="filterzeile">
      <${Knopf} an=${filter.favorit} klick=${() => setFilter({ favorit: !filter.favorit })}>Favoriten<//>
      <${Knopf} an=${filter.schnell} klick=${() => setFilter({ schnell: !filter.schnell })}>Bis 30 Min.<//>
      ${schlagworte(alle).map((s) => html`<${Knopf} key=${s} an=${filter.schlagwort === s} klick=${() => setFilter({ schlagwort: filter.schlagwort === s ? null : s })}>${s}<//>`)}
    </div>
    ${treffer.length ? html`<ul class="kacheln">${treffer.map((r) => { const an = wahl?.includes(r.id); return html`<li key=${r.id}><a href=${`#/rezept/${r.id}`} class=${an ? 'gewaehlt' : ''}
          ...${wahl ? { role: 'checkbox', 'aria-checked': an ? 'true' : 'false', onClick: (e) => { e.preventDefault(); setWahl(an ? wahl.filter((x) => x !== r.id) : [...wahl, r.id]); } } : {}}>
        <${Foto} rezept=${r} pfad=${r.bild && kachel(r.bild)} />
        ${an && html`<span class="kachel-haken"><${Symbol} name="haken" /></span>`}
        ${favoriten.has(r.id) && html`<span class="kachel-herz" role="img" aria-label="Favorit"><${Symbol} name="herz" voll /></span>`}
        <h2>${r.titel}</h2>${r.dauer_min ? html`<p>${dauerText(r.dauer_min)}</p>` : ''}</a></li>`; })}</ul>`
      : html`<div class="nichts"><p>Kein Rezept passt dazu.</p>${aktiv && html`<button type="button" class="knopf still"
          onClick=${() => { gemerkt.filter = { text: '' }; setFilterRoh(gemerkt.filter); }}>Suche zurücksetzen</button>`}</div>`}
    ${gewaehlt.length > 0 && html`<div class="aktion"><a class="knopf" href=${wahlAdresse(gewaehlt)}>${gewaehlt.length === 1 ? '1 Rezept' : `${gewaehlt.length} Rezepte`} einkaufen</a></div>`}
  </main>`;
}
