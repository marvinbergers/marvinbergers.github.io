// Tagebuch-Übersicht: Wochenleiste, eine Karte je Tag (nach Monat), Stunden-Auswertung als Unterseite.
import { html } from '../vendor/htm.js';
import { useState, useRef } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad, useUrls } from './hooks.js';
import { berlinDate } from '../lib/days.js';
import { weatherText } from '../lib/weather.js';
import { summarizeHours, hoursLabel } from '../lib/hours.js';
import { tagesKarten, nachMonat, wocheVon, verschiebeWoche, wochentagKurz, monatTitel, monatKurz } from '../lib/tagebuch.js';
import { Symbol } from './symbole.js';
import { Seitenkopf, UnterKopf } from './Seitenkopf.js';
import { DayEntry } from './DayEntry.js';
import { EintragBlatt } from './EintragBlatt.js';

const ladeAlles = (quelle) => Promise.all(['tage', 'tag_abschnitte', 'anwesenheit', 'fotos', 'personen', 'kosten_gewerke'].map((t) => quelle.list(t)))
  .then(([tage, abschnitte, anwesenheit, fotos, personen, gewerke]) => ({ tage, abschnitte, anwesenheit, fotos, personen, gewerke }));

export function Diary({ heute = berlinDate(new Date()) }) {
  const api = useApi();
  const [montag, setMontag] = useState(() => wocheVon(heute)[0]);
  const wisch = useRef(null);
  const [neu, setNeu] = useState(false);
  const [gewaehlt, setGewaehlt] = useState(null); // gewählter Monat; sonst der Monat der gezeigten Woche
  const zeigeWoche = (m) => { setGewaehlt(null); setMontag(m); };
  const d = useLoad(async (quelle) => {
    const x = await ladeAlles(quelle);
    return { karten: tagesKarten(x), stunden: summarizeHours(x.anwesenheit, x.tage, x.personen, x.gewerke) };
  });
  const karten = d.data?.karten ?? [];
  const urls = useUrls(api, karten.flatMap((k) => k.fotos.slice(0, 3).map((f) => f.key_vorschau)));
  const gruppen = nachMonat(karten);
  const woche = wocheVon(montag);
  const mitInhalt = new Set(karten.map((k) => k.datum));
  const monat = gewaehlt ?? woche[3].slice(0, 7);
  const monate = [...new Set([monat, heute.slice(0, 7), ...gruppen.map((g) => g.monat)])].sort().reverse();
  const springe = (m) => {
    setMontag(wocheVon(`${m}-01`)[0]); setGewaehlt(m);
    document.querySelector(`[data-monat="${m}"]`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };
  const s = d.data?.stunden;

  return html`<div class="tagebuch">
    <${Seitenkopf} titel="Tagebuch" bereich="tagebuch">
      <select class="pille monat" aria-label="Monat" value=${monat} onChange=${(e) => springe(e.target.value)}>
        ${monate.map((m) => html`<option value=${m}>${monatKurz(m)}</option>`)}
      </select>
    <//>
    <div class="wochenleiste karte" onPointerDown=${(e) => { wisch.current = { x: e.clientX, y: e.clientY }; }}
      onPointerUp=${(e) => {
        const w = wisch.current; wisch.current = null; if (!w) return;
        const dx = e.clientX - w.x;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - w.y)) zeigeWoche(verschiebeWoche(montag, dx < 0 ? 1 : -1));
      }} onPointerCancel=${() => { wisch.current = null; }}>
      <button class="woche-pfeil" aria-label="Vorige Woche" onClick=${() => zeigeWoche(verschiebeWoche(montag, -1))}>‹</button>
      ${woche.map((t) => html`<a class=${`wochentag${t === heute ? ' heute' : ''}${mitInhalt.has(t) ? ' hat' : ''}`} data-datum=${t}
        href=${`#/tagebuch?datum=${t}`} draggable=${false}><small>${wochentagKurz(t)}</small><b>${Number(t.slice(8))}</b></a>`)}
      <button class="woche-pfeil" aria-label="Nächste Woche" onClick=${() => zeigeWoche(verschiebeWoche(montag, 1))}>›</button>
    </div>
    ${d.data && karten.length === 0 && html`<p class="leer">Noch keine Einträge.</p>`}
    ${gruppen.map((g) => html`<section class="monatsgruppe" data-monat=${g.monat}><h3>${g.titel}</h3>
      ${g.karten.map((k) => html`<${TagKarte} k=${k} urls=${urls} />`)}
    </section>`)}
    ${s && s.erfassteTage > 0 && html`<a class="karte listenzeile" href="#/tagebuch?stunden">
      <span class="flex1"><b>Stunden (Eigenleistung)</b><small class="hinweis">${hoursLabel(s.erfassteTage, s.tageGesamt)}</small></span><span aria-hidden="true">›</span></a>`}
    <button class="fab breit primaer neuer-eintrag" onClick=${() => setNeu(true)}>＋ Eintrag</button>
    ${neu && html`<${EintragBlatt} datum=${heute} onClose=${() => setNeu(false)} onGespeichert=${d.reload} />`}
  </div>`;
}

function TagKarte({ k, urls }) {
  const wetter = weatherText(k.tag?.wetter);
  return html`<a class="karte tag-karte" data-tag=${k.datum} href=${`#/tagebuch?datum=${k.datum}`}>
    <div class="tag-datum"><b>${Number(k.datum.slice(8))}</b><small>${wochentagKurz(k.datum)}</small></div>
    <div class="tag-inhalt">
      ${wetter && html`<div class="hinweis tag-wetter">${wetter}</div>`}
      ${k.texte.length > 0 && html`<div class="vorschau-text">${k.texte.join(' · ')}</div>`}
      ${k.fotos.length > 0 && html`<div class="tag-fotos">${k.fotos.slice(0, 3).map((f) => html`<img src=${urls[f.key_vorschau] ?? ''} alt="" loading="lazy" />`)}
        ${k.fotos.length > 3 && html`<span class="mehr">+${k.fotos.length - 3}</span>`}</div>`}
      <div class="abzeichen">
        ${k.leute > 0 && html`<span class="abz"><${Symbol} name="personen" size=${15} /> ${k.leute}${k.stunden > 0 ? ` · ${k.stunden} h` : ''}</span>`}
        ${k.gewerke.map((g) => html`<span class="abz">${g}</span>`)}
        ${k.problem && html`<span class="abz problem">Problem</span>`}
      </div>
    </div>
  </a>`;
}

function StundenSeite() {
  const d = useLoad(async (quelle) => {
    const x = await ladeAlles(quelle);
    return summarizeHours(x.anwesenheit, x.tage, x.personen, x.gewerke);
  });
  const s = d.data;
  const tabelle = (zeilen) => html`<table class="tabelle"><tbody>${zeilen.map(([n, h]) => html`<tr><td>${n}</td><td>${h} h</td></tr>`)}</tbody></table>`;
  return html`<div class="stunden-seite">
    <${UnterKopf} titel="Stunden (Eigenleistung)" zurueck="Tagebuch" href="#/tagebuch" />
    ${s && html`<p class="hinweis">${hoursLabel(s.erfassteTage, s.tageGesamt)}</p>
      <section class="karte"><h3>Nach Person</h3>${tabelle(s.proPerson.map((p) => [p.name, p.stunden]))}</section>
      <section class="karte"><h3>Nach Monat</h3>${tabelle(s.proMonat.map((m) => [m.monat ? monatTitel(m.monat) : '–', m.stunden]))}</section>
      <section class="karte"><h3>Nach Gewerk</h3>${tabelle(s.proGewerk.map((g) => [g.gewerk, g.stunden]))}</section>`}
  </div>`;
}

/** Route #/tagebuch, #/tagebuch?datum=YYYY-MM-DD bzw. #/tagebuch?stunden */
export function TagebuchView() {
  const p = new URLSearchParams((location.hash.split('?')[1]) ?? '');
  if (p.has('stunden')) return html`<${StundenSeite} />`;
  const datum = p.get('datum');
  if (datum && /^\d{4}-\d{2}-\d{2}$/.test(datum)) {
    return html`<${DayEntry} key=${datum} datum=${datum} />`;
  }
  return html`<${Diary} />`;
}
