// Reiter „Gewerke“: Balkenplan (wann ist was ungefähr dran?) und die nächsten Fristen.
// Daten kommen aus kosten_gewerke / kosten_fristen; schreiben darf nur, wer Kosten bearbeiten darf.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { useLoad } from './hooks.js';
import { Seitenkopf } from './Seitenkopf.js';
import { GewerkPlanBlatt, Wochenstunden } from './GewerkPlan.js';
import { eigenleistungEnden, wirksamesEnde, standVon, achse, lage, fristenSortiert, tageBis } from '../lib/zeitplan.js';

const heuteIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const MON = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
export const datumDe = (d) => { const [y, m, t] = d.split('-'); return `${t}.${m}.${y}`; };
const mehrzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;

/** „in 6 Tagen“, „heute“, „seit 3 Tagen überfällig“ … */
export function wann(datum, heute) {
  const n = tageBis(datum, heute);
  if (n === 0) return 'heute';
  if (n === 1) return 'morgen';
  if (n === -1) return 'seit gestern überfällig';
  return n > 0 ? `in ${n} Tagen` : `seit ${-n} Tagen überfällig`;
}

export function GewerkeView({ heute = heuteIso() }) {
  const [gewaehlt, setGewaehlt] = useState(null);
  const [alleFristen, setAlleFristen] = useState(false);
  const daten = useLoad(async (quelle) => {
    const [gewerke, fristen, angebote, personen, nutzer] = await Promise.all([
      quelle.list('kosten_gewerke'), quelle.list('kosten_fristen').catch(() => []), quelle.list('kosten_angebote').catch(() => []),
      quelle.list('personen'), quelle.list('erlaubte_nutzer').catch(() => []),
    ]);
    const ich = nutzer.find((n) => `${n.email}`.toLowerCase() === `${quelle.me?.email}`.toLowerCase());
    return { gewerke, fristen, angebote, personen, darf: ich?.kosten === 'bearbeiten' };
  });

  const kopf = html`<${Seitenkopf} titel="Gewerke" bereich="gewerke" />`;
  if (daten.loading) return html`<div class="gewerke-seite">${kopf}<p class="hinweis">Lädt …</p></div>`;
  if (daten.error) return html`<div class="gewerke-seite">${kopf}<div class="karte"><p>Gewerke konnten nicht geladen werden.</p>
    <p class="hinweis">${daten.error.message ?? ''}</p><button onClick=${daten.reload}>Nochmal</button></div></div>`;

  const { gewerke, fristen, angebote, personen, darf } = daten.data;
  const el = eigenleistungEnden(gewerke, personen);
  const ende = (g) => wirksamesEnde(g, el);
  const name = new Map(gewerke.map((g) => [g.id, g.name]));
  const geplant = gewerke.filter((g) => g.start).sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name, 'de'));
  const ungeplant = gewerke.filter((g) => !g.start).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  const sichtbareFristen = fristen.filter((f) => name.has(f.gewerk_id));
  const { offen, ueberfaellig } = fristenSortiert(sichtbareFristen, heute);
  const a = achse([...geplant.map((g) => ({ start: g.start, ende: ende(g) })), ...offen.map((f) => ({ start: f.datum }))], heute);
  const ctx = { heute, darf, angebote, fristen: sichtbareFristen, el, personen, reload: daten.reload };

  const naechste = offen.find((f) => f.datum >= heute);
  const unter = [mehrzahl(geplant.length, 'Gewerk geplant', 'Gewerke geplant')];
  if (naechste) unter.push(`nächste Frist ${wann(naechste.datum, heute)}`);

  return html`<div class="gewerke-seite">
    ${kopf}
    <p class="gw-kopf">${unter.join(' · ')}${ueberfaellig > 0 && html` · <span class="warn">${mehrzahl(ueberfaellig, 'Frist', 'Fristen')} überfällig</span>`}</p>

    <section class="karte gw-plan">
      <h2 class="gw-h">Zeitplan</h2>
      ${geplant.length === 0 ? html`<p class="hinweis">Noch kein Gewerk hat einen Zeitraum. Tippe unten auf ein Gewerk und trage ein, wann es ungefähr dran ist.</p>`
        : html`<div class="gw-scroll"><div class="gw-gantt" style=${`--monate: ${a.monate.length}`}>
        <div class="gw-monate"><i class="gw-ecke"></i>${a.monate.map((m) => html`<span key=${m.key}>${m.label}${m.label === 'Jan' ? html`<small>${String(m.jahr).slice(2)}</small>` : ''}</span>`)}</div>
        ${geplant.map((g) => html`<${Zeile} key=${g.id} g=${g} a=${a} heute=${heute} ende=${ende(g)} info=${el.get(g.id)}
          fristen=${sichtbareFristen.filter((f) => f.gewerk_id === g.id)} onClick=${() => setGewaehlt(g.id)} />`)}
      </div></div>
      <div class="gw-legende"><span><i></i>Firma</span><span><i class="eigen"></i>Eigenleistung</span><span><i class="enthalten"></i>enthalten</span>
        <span><i class="optional"></i>optional</span><span><i class="fertig"></i>fertig</span><span><b class="gw-raute-leg"></b>Frist</span></div>`}
    </section>

    <section class="karte gw-fristen">
      <h2 class="gw-h">Nächste Fristen</h2>
      ${offen.length === 0 && html`<p class="hinweis">Keine offenen Fristen.</p>`}
      ${(alleFristen ? offen : offen.slice(0, 3)).map((f) => html`<button class="gw-frist" key=${f.id} onClick=${() => setGewaehlt(f.gewerk_id)}>
        <span class=${`gw-datum${tageBis(f.datum, heute) <= 14 ? ' bald' : ''}`}>${Number(f.datum.slice(8))}.<small>${MON[Number(f.datum.slice(5, 7)) - 1]}</small></span>
        <span class="gw-frist-text"><b>${name.get(f.gewerk_id)}: ${f.text}</b><small class=${f.datum < heute ? 'warn' : ''}>${wann(f.datum, heute)}</small></span>
      </button>`)}
      ${offen.length > 3 && html`<button class="link gw-alle" onClick=${() => setAlleFristen(!alleFristen)}>${alleFristen ? 'Weniger zeigen' : `Alle Fristen (${offen.length})`}</button>`}
    </section>

    ${ungeplant.length > 0 && html`<details class="karte gw-ungeplant">
      <summary>Noch nicht geplant (${ungeplant.length})</summary>
      ${ungeplant.map((g) => html`<button class="listenzeile gw-ungeplant-zeile" key=${g.id} onClick=${() => setGewaehlt(g.id)}>
        <span class="flex1"><b>${g.name}</b><small class="hinweis">${g.bereich} · ${standVon(g, angebote, heute)}</small></span><span aria-hidden="true">›</span></button>`)}
    </details>`}

    <${Wochenstunden} personen=${personen} darf=${darf} neu=${daten.reload} />

    ${gewaehlt && gewerke.some((g) => g.id === gewaehlt) && html`<${GewerkPlanBlatt} g=${gewerke.find((g) => g.id === gewaehlt)} gewerke=${gewerke}
      ctx=${ctx} onClose=${() => setGewaehlt(null)} />`}
  </div>`;
}

function Zeile({ g, a, heute, ende, info, fristen, onClick }) {
  const art = g.fertig_am ? 'fertig' : g.status === 'enthalten' ? 'enthalten' : g.status === 'optional' ? 'optional' : g.eigenleistung ? 'eigen' : '';
  const ohneEnde = !ende;
  const l = lage(g.start, ende ?? g.start, a);
  const titel = ohneEnde
    ? `ab ${datumDe(g.start)} – Ende offen${info && !info.ende ? ' (keine Wochenstunden eingetragen)' : ''}`
    : `${datumDe(g.start)} – ${datumDe(ende)}${info?.errechnet ? ' (errechnet)' : ''}`;
  const h = lage(heute, heute, a);
  return html`<button class="gw-zeile" data-gewerk=${g.id} onClick=${onClick} aria-label=${`${g.name}, ${titel}`}>
    <span class="gw-name">${g.name}</span>
    <span class="gw-spur">
      <span class=${['gw-balken', art, ohneEnde && 'ohne-ende'].filter(Boolean).join(' ')} title=${titel}
        style=${`left: ${l.links}%; width: ${ohneEnde ? 'auto' : `max(${l.breite}%, 6px)`}`}></span>
      ${fristen.filter((f) => f.datum >= a.von).map((f) => { const p = lage(f.datum, f.datum, a); return html`<span key=${f.id} class=${`gw-raute${f.erledigt_am ? ' erledigt' : ''}`}
        style=${`left: ${p.links + p.breite / 2}%`} title=${`${f.text} · ${datumDe(f.datum)}`}></span>`; })}
      <span class="gw-heute" style=${`left: ${h.links + h.breite / 2}%`}></span>
    </span>
  </button>`;
}
