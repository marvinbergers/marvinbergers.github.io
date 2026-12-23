// Pop-up eines Gewerks in der Gewerke-Übersicht (Stand, Zeitraum, Aufwand, Fristen, fertig)
// und die Karte „Wochenstunden“ für die Eigenleistung. Ändern dürfen nur Kosten-Bearbeiter.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { Blatt } from './Blatt.js';
import { Symbol } from './symbole.js';
import { standVon } from '../lib/zeitplan.js';

const datumDe = (d) => { const [y, m, t] = d.split('-'); return `${t}.${m}.${y}`; };
const letzterTag = (monat) => { const [j, m] = monat.split('-').map(Number); return new Date(Date.UTC(j, m, 0)).toISOString().slice(0, 10); };
const istMonatsgenau = (g) => (!g.start || g.start.endsWith('-01')) && (!g.ende || g.ende === letzterTag(g.ende.slice(0, 7)));
const summeStunden = (personen) => personen.reduce((s, p) => s + (Number(p.stunden_pro_woche) || 0), 0);

export function GewerkPlanBlatt({ g, gewerke = [], ctx, onClose }) {
  const api = useApi();
  const { heute, darf, angebote, fristen, el, personen, reload } = ctx;
  const [genau, setGenau] = useState(!istMonatsgenau(g));
  const [fehler, setFehler] = useState('');
  const [frist, setFrist] = useState({ datum: '', text: '' });
  const info = el.get(g.id);
  const stand = standVon(g, angebote, heute, g.ende ?? info?.ende ?? null);
  const beauftragt = angebote.find((a) => a.gewerk_id === g.id && (a.status === 'beauftragt' || a.status === 'Nachtrag beauftragt'));
  const anzahlAngebote = angebote.filter((a) => a.gewerk_id === g.id && a.status !== 'abgelehnt').length;
  const enthaltenIn = g.status === 'enthalten' ? gewerke.find((x) => x.id === g.enthalten_in)?.name : null;
  const untertitel = [g.bereich, g.status === 'optional' && 'optional', enthaltenIn && `enthalten in ${enthaltenIn}`].filter(Boolean).join(' · ');
  const meine = fristen.filter((f) => f.gewerk_id === g.id).sort((a, b) => a.datum.localeCompare(b.datum));
  const ende = g.ende ?? info?.ende ?? null;

  const speichere = async (patch) => {
    const neu = { start: g.start ?? null, ende: g.ende ?? null, ...patch };
    if (neu.start && neu.ende && neu.ende < neu.start) { setFehler('Ende liegt vor dem Start – nicht gespeichert.'); return; }
    setFehler('');
    await api.update('kosten_gewerke', g.id, patch);
    reload();
  };
  const datumAus = (feld, wert) => {
    if (!wert) return null;
    if (genau) return wert;
    return feld === 'start' ? `${wert}-01` : letzterTag(wert);
  };
  const feldWert = (d) => (d ? (genau ? d : d.slice(0, 7)) : '');
  const fristAendern = async (id, patch) => { await api.update('kosten_fristen', id, patch); reload(); };

  return html`<${Blatt} titel=${g.name} untertitel=${untertitel} onClose=${onClose}>
    <div class="gw-blatt">
      <div class="gw-blatt-stand">
        <span class=${`gw-stand stand-${stand.replace(/\s/g, '-').toLowerCase()}`}>${stand}</span>
        <span class="hinweis">${beauftragt ? `Firma: ${beauftragt.firma}` : anzahlAngebote ? `${anzahlAngebote} Angebot${anzahlAngebote === 1 ? '' : 'e'}` : g.eigenleistung ? '' : 'noch keine Firma'}</span>
      </div>

      <section class="gw-abschnitt">
        <h3>Ausführung</h3>
        ${darf ? html`<div class="gw-ausfuehrung" role="group" aria-label="Ausführung">
            ${[['firma', 'Firma', false], ['eigen', 'Eigenleistung', true]].map(([w, t, el]) => html`<button type="button" data-wert=${w}
              aria-pressed=${!!g.eigenleistung === el ? 'true' : 'false'} onClick=${() => !!g.eigenleistung !== el && speichere({ eigenleistung: el })}>${t}</button>`)}
          </div>`
          : html`<p class="gw-ausfuehrung">${g.eigenleistung ? 'Eigenleistung' : 'Firma'}</p>`}
      </section>

      <section class="gw-abschnitt">
        <h3>Zeitraum</h3>
        ${darf ? html`<div class="gw-zeitraum">
            <label>Start<input type=${genau ? 'date' : 'month'} name="start" value=${feldWert(g.start)}
              onChange=${(e) => speichere({ start: datumAus('start', e.target.value) })} /></label>
            <label>Ende${g.eigenleistung ? ' (leer = errechnen)' : ''}<input type=${genau ? 'date' : 'month'} name="ende" value=${feldWert(g.ende)}
              onChange=${(e) => speichere({ ende: datumAus('ende', e.target.value) })} /></label>
          </div>
          <label class="gw-genau"><input type="checkbox" role="switch" name="genau" checked=${genau} onClick=${() => setGenau(!genau)} /> <span>genaues Datum</span></label>`
          : html`<p>${g.start ? `${datumDe(g.start)} – ${ende ? datumDe(ende) : 'offen'}` : 'noch nicht geplant'}</p>`}
        ${fehler && html`<p class="fehler">${fehler}</p>`}
      </section>

      ${g.eigenleistung && html`<section class="gw-abschnitt">
        <h3>Eigenleistung</h3>
        ${darf ? html`<label>Aufwand (Stunden)<input type="number" inputmode="numeric" min="0" step="5" name="aufwand" value=${g.aufwand_stunden ?? ''}
            onChange=${(e) => speichere({ aufwand_stunden: e.target.value === '' ? null : Number(e.target.value) })} /></label>`
          : html`<p>Aufwand: ${g.aufwand_stunden ? `${g.aufwand_stunden} Stunden` : 'nicht eingetragen'}</p>`}
        <p class="hinweis">${eigenText(g, info, summeStunden(personen))}</p>
        ${darf && g.ende && html`<button class="link" onClick=${() => speichere({ ende: null })}>Ende wieder errechnen</button>`}
      </section>`}

      <section class="gw-abschnitt">
        <h3>Fristen</h3>
        ${meine.length === 0 && html`<p class="hinweis">Keine Fristen.</p>`}
        ${meine.map((f) => html`<div class=${`gw-blatt-frist${f.erledigt_am ? ' erledigt' : ''}${!f.erledigt_am && f.datum < heute ? ' ueberfaellig' : ''}`} data-frist=${f.id} key=${f.id}>
          ${darf ? html`<button class="gw-haken" aria-label="erledigt" aria-pressed=${f.erledigt_am ? 'true' : 'false'}
            onClick=${() => fristAendern(f.id, { erledigt_am: f.erledigt_am ? null : heute })}>${f.erledigt_am ? '✓' : ''}</button>`
            : html`<span class="gw-haken" aria-hidden="true">${f.erledigt_am ? '✓' : ''}</span>`}
          <span class="flex1"><b>${f.text}</b><small class="hinweis">${datumDe(f.datum)}${f.erledigt_am ? ` · erledigt am ${datumDe(f.erledigt_am)}` : ''}</small></span>
          ${darf && html`<button class="gw-weg" aria-label="Frist löschen" onClick=${async () => { await api.softDelete('kosten_fristen', f.id); reload(); }}><${Symbol} name="zu" size=${18} /></button>`}
        </div>`)}
        ${darf && html`<div class="gw-neue-frist">
          <input type="date" name="frist-datum" aria-label="Datum der Frist" value=${frist.datum} onChange=${(e) => setFrist({ ...frist, datum: e.target.value })} />
          <input name="frist-text" placeholder="z. B. beauftragen" aria-label="Was ist zu tun?" value=${frist.text} onInput=${(e) => setFrist({ ...frist, text: e.target.value })} />
          <button disabled=${!frist.datum || !frist.text.trim()} onClick=${async () => {
            await api.insert('kosten_fristen', { gewerk_id: g.id, datum: frist.datum, text: frist.text.trim() });
            setFrist({ datum: '', text: '' }); reload();
          }}>Frist hinzufügen</button>
        </div>`}
      </section>

      <div class="gw-blatt-fuss">
        ${darf && (g.fertig_am
          ? html`<span class="hinweis">Fertig seit ${datumDe(g.fertig_am)}</span><button class="link" onClick=${() => speichere({ fertig_am: null })}>fertig aufheben</button>`
          : html`<button onClick=${() => speichere({ fertig_am: heute })}>Als fertig markieren</button>`)}
        ${!darf && g.fertig_am && html`<span class="hinweis">Fertig seit ${datumDe(g.fertig_am)}</span>`}
        <button class="link" onClick=${() => { location.hash = `#/kosten?gewerk=${g.id}`; }}>Kosten ansehen</button>
      </div>
    </div>
  <//>`;
}

function eigenText(g, info, summe) {
  if (!(Number(g.aufwand_stunden) > 0)) return 'Trage den Aufwand in Stunden ein, dann rechnet die App das Ende aus den Wochenstunden.';
  if (!g.start) return 'Trage einen Start ein, dann rechnet die App das Ende aus.';
  if (!info?.errechnet) return info?.fehlen > 0 ? `Bis zum gesetzten Ende fehlen ca. ${info.fehlen} Stunden.` : 'Die Zeit bis zum gesetzten Ende reicht.';
  if (summe <= 0) return 'Ende offen – keine Wochenstunden eingetragen (unten auf der Seite).';
  return info.ende ? `Ende errechnet: ${datumDe(info.ende)} (bei ${summe} h/Woche, geteilt mit gleichzeitiger Eigenleistung)` : 'Ende offen.';
}

/** Wer arbeitet wie viele Stunden pro Woche an der Eigenleistung? */
export function Wochenstunden({ personen, darf, neu }) {
  const api = useApi();
  if (!personen.length) return null;
  const liste = [...personen].sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return html`<section class="karte gw-wochenstunden">
    <h2 class="gw-h">Eigenleistung: Wer arbeitet wie viel?</h2>
    ${liste.map((p) => html`<div class="gw-person" key=${p.id}>
      <span class="flex1">${p.name}</span>
      ${darf ? html`<label class="gw-stunden"><input type="number" inputmode="numeric" min="0" max="168" step="1" name=${`stunden-${p.id}`}
          aria-label=${`Stunden pro Woche ${p.name}`} value=${Number(p.stunden_pro_woche) || 0}
          onChange=${async (e) => { await api.update('personen', p.id, { stunden_pro_woche: Number(e.target.value) || 0 }); neu(); }} /> h</label>`
        : html`<span>${Number(p.stunden_pro_woche) || 0} h</span>`}
    </div>`)}
    <p class="gw-summe">Zusammen <b>${summeStunden(personen)} h/Woche</b></p>
  </section>`;
}
