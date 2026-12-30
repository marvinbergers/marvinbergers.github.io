import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { dauerText } from '../lib/suche.js';
import { wahlAdresse } from '../lib/bring.js';
import { schrittText, zeigeMenge } from '../lib/zutaten.js';
import { Karte } from './Karte.js';
import { Kopf } from './Rahmen.js';
import { Einplanen } from './Woche.js';
import { Foto, Regler, Symbol, melde, useStore, versuche } from './basis.js';

const STUFEN = { 1: 'einfach', 2: 'mittel', 3: 'anspruchsvoll' };
const tag = (t) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
const host = (l) => { try { return new URL(l).host.replace(/^www\./, ''); } catch { return l; } };

function Zutaten({ liste, portionen }) {
  return html`<ul class="zutaten">${liste.map((z, i) => html`<li key=${i}><span class="menge">${zeigeMenge(z, portionen)}</span><span>${z.name}</span></li>`)}</ul>`;
}

function Notizen({ rezept, store }) {
  const [text, setText] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const liste = store.daten.notizen.filter((n) => n.rezept_id === rezept.id);
  const senden = async (e) => {
    e.preventDefault();
    if (!text.trim() || laeuft) return;
    setLaeuft(true);
    await versuche(store.notiz(rezept.id, text.trim()).then(() => setText('')), 'Speichern');
    setLaeuft(false);
  };
  const weg = (n) => versuche(store.notizWeg(n.id).then(() => melde('Notiz gelöscht', { text: 'Rückgängig', tun: () => versuche(store.notiz(rezept.id, n.text), 'Wiederherstellen') })), 'Löschen');
  return html`<section class="notizen"><h2>Notizen</h2>
    ${liste.map((n) => html`<div class="notiz" key=${n.id}><p>${n.text}</p><small>${n.name ? `${n.name}, ` : ''}${tag(n.erstellt_am)}</small>
      <button type="button" class="rund" aria-label="Notiz löschen" onClick=${() => weg(n)}><${Symbol} name="zu" /></button></div>`)}
    <form onSubmit=${senden}><input value=${text} maxlength="2000" aria-label="Neue Notiz" placeholder="Beim nächsten Mal …" onInput=${(e) => setText(e.target.value)} />
      <button type="submit" class="knopf still" disabled=${laeuft || !text.trim()}>Notieren</button></form></section>`;
}

export function Rezept({ id, start }) {
  const store = useStore();
  const r = store.rezept(id);
  const [gewaehlt, setGewaehlt] = useState(start);
  // In der Adresse, damit die Portionen beim Zurückkommen aus Kochmodus und Einkauf noch stimmen.
  const setPortionen = (n) => { setGewaehlt(n); history.replaceState(history.state, '', `#/rezept/${id}/${n}`); };
  if (!r) return html`<main class="seite nichts"><p>Dieses Rezept gibt es nicht mehr.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;
  const portionen = gewaehlt ?? r.portionen;
  const meine = store.meine(id);
  const andere = store.daten.bewertungen.filter((b) => b.rezept_id === id && b.nutzer_id !== store.daten.ich && b.sterne);
  const bewerte = (teil) => versuche(store.bewerten(id, teil), 'Speichern');
  const vorrat = r.zutaten.filter((z) => z.vorrat);
  const einkauf = r.zutaten.filter((z) => !z.vorrat);
  const fakten = [dauerText(r.dauer_min), STUFEN[r.schwierigkeit], ...r.schlagworte].filter(Boolean);

  return html`<main class="rezept tief">
    <${Kopf} titel=${r.titel} zurueck="#/">
      <button type="button" class=${`rund glas ${meine?.favorit ? 'an' : ''}`} aria-label="Favorit" aria-pressed=${meine?.favorit ? 'true' : 'false'}
        onClick=${() => bewerte({ favorit: !meine?.favorit })}><${Symbol} name="herz" voll=${meine?.favorit} /></button>
      <a class="rund glas" href=${`#/rezept/${id}/bearbeiten`} aria-label="Bearbeiten"><${Symbol} name="stift" /></a><//>
    <${Foto} rezept=${r} pfad=${r.bild} klasse="gross" />
    <div class="blatt">
      <header><h1>${r.titel}</h1>${r.untertitel && html`<p class="untertitel">${r.untertitel}</p>`}
        ${fakten.length > 0 && html`<ul class="fakten">${fakten.map((f) => html`<li key=${f}>${f}</li>`)}</ul>`}
        <${Einplanen} rezept=${r} portionen=${portionen} /></header>
      <div class="spalten">
        <section class="zutaten-teil">
          <div class="zutaten-kopf"><h2>Zutaten</h2>
            <${Regler} portionen=${portionen} setze=${setPortionen} /></div>
          ${einkauf.length > 0 && html`<${Zutaten} liste=${einkauf} portionen=${portionen} />`}
          ${vorrat.length > 0 && html`<h3>Aus dem Vorrat</h3><${Zutaten} liste=${vorrat} portionen=${portionen} />`}
          ${!r.zutaten.length && html`<p class="still-text">Noch keine Zutaten. <a href=${`#/rezept/${id}/bearbeiten`}>Zutaten ergänzen</a></p>`}
        </section>
        <section class="schritte-teil"><h2>Zubereitung</h2>
          ${r.schritte.length ? html`<ol class="schritte">${r.schritte.map((s, i) => html`<li key=${i}>${schrittText(s.text, portionen)}</li>`)}</ol>`
            : html`<p class="still-text">Noch keine Schritte. <a href=${`#/rezept/${id}/bearbeiten`}>Schritte ergänzen</a></p>`}
          ${r.quell_link && html`<p><a href=${r.quell_link} target="_blank" rel="noopener noreferrer">Original auf ${host(r.quell_link)}</a></p>`}
        </section>
      </div>
      <section class="bewertung"><h2>Wie war’s?</h2>
        <div class="sterne" role="group" aria-label="Deine Bewertung">${[1, 2, 3, 4, 5].map((n) => html`<button type="button" key=${n} class=${(meine?.sterne ?? 0) >= n ? 'an' : ''}
          aria-label=${n === 1 ? '1 Stern' : `${n} Sterne`} aria-pressed=${meine?.sterne === n ? 'true' : 'false'}
          onClick=${() => bewerte({ sterne: meine?.sterne === n ? null : n })}><${Symbol} name="stern" voll=${(meine?.sterne ?? 0) >= n} /></button>`)}</div>
        ${andere.map((b) => html`<p class="still-text" key=${b.nutzer_id}>${b.name ?? 'Andere Person'}: ${b.sterne} von 5 Sternen</p>`)}
      </section>
      ${(r.karte_vorn || r.karte_hinten) && html`<details class="original"><summary>Originalkarte ansehen</summary><${Karte} rezept=${r} zuerst="vorn" /></details>`}
      <${Notizen} rezept=${r} store=${store} />
      ${(r.zutaten.length > 0 || r.schritte.length > 0) && html`<div class="aktion">
        ${r.zutaten.length > 0 && html`<a class="knopf hell" href=${wahlAdresse([{ rezept: r, portionen }])}>In Bring</a>`}
        ${r.schritte.length > 0 && html`<a class="knopf" href=${`#/kochen/${id}:${portionen}/1`}>Kochen</a>`}</div>`}
    </div></main>`;
}
