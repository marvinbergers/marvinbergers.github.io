// Unterseiten der Kosten (#/kosten?seite=…): Listen, Einstellungen und Auswertungen, jeweils mit „‹ Kosten“ zurück.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { Bestaetigung } from './Bestaetigung.js';
import { KopfRechts, UnterKopf } from './Seitenkopf.js';
import { BereicheDiagramm, GewerkeListe, AbflussDiagramm, Legende } from './KostenCharts.js';
import { Formular, EINSTELLUNG_FELDER, EintragZeile, neuSortiert, zahlLesen, simLesen, simSchreiben, euroMitVorzeichen } from './KostenFormulare.js';
import { nachtragIds } from './KostenGewerk.js';
import { rechne, hinweise, abfluss, simuliere, budgetAenderungen, spartippsAnfrage, formatEuro, datumDe, belegBetrag } from '../lib/kosten.js';

const TITEL = {
  belege: 'Alle Belege', angebote: 'Alle Angebote', einstellungen: 'Kosten-Einstellungen', hinweise: 'Hinweise',
  diagramm: 'Diagramm nach Gewerk', steuer: 'Steuer & Förderung', verpflichtung: 'Ausbauverpflichtung',
  simulation: 'Was wäre, wenn …', spartipps: 'Spartipps',
};
export const istKostenSeite = (s) => s in TITEL;

export function KostenSeite({ ctx }) {
  const s = ctx.seite;
  return html`<div class="k-seite">
    <${UnterKopf} titel=${TITEL[s]} zurueck="Kosten" href="#/kosten" klasse="k-seitentitel">
      ${!ctx.darf && html`<span class="k-chip">nur lesen</span>`}
      <${KopfRechts} bereich="kosten" />
    <//>
    ${s === 'belege' && html`<${EintragListe} ctx=${ctx} typ="beleg" />`}
    ${s === 'angebote' && html`<${EintragListe} ctx=${ctx} typ="angebot" />`}
    ${s === 'einstellungen' && html`<${Einstellungen} ctx=${ctx} />`}
    ${s === 'hinweise' && html`<${HinweisSeite} ctx=${ctx} />`}
    ${s === 'diagramm' && html`<${DiagrammSeite} ctx=${ctx} />`}
    ${s === 'steuer' && html`<${SteuerSeite} ctx=${ctx} />`}
    ${s === 'verpflichtung' && html`<${VerpflichtungSeite} ctx=${ctx} />`}
    ${s === 'simulation' && html`<${SimulationSeite} ctx=${ctx} />`}
    ${s === 'spartipps' && html`<${SpartippsSeite} ctx=${ctx} />`}
  </div>`;
}

const OFFEN = { beleg: (x) => !x.bezahlt_am, angebot: (x) => ['Angebot', 'Vergleichsangebot', 'Nachtrag offen'].includes(x.status) };

function EintragListe({ ctx, typ }) {
  const [filter, setFilter] = useState('alle');
  const quelle = typ === 'beleg' ? ctx.belege : ctx.angebote;
  const liste = neuSortiert(quelle).filter((x) => filter === 'alle' || (filter === 'ungeprueft' && !x.geprueft) || (filter === 'offen' && OFFEN[typ](x)));
  const nt = nachtragIds(ctx.angebote);
  return html`<div>
    <div class="zeile k-filter">
      <div class="knopfgitter klein">
        ${[['alle', 'alle'], ['ungeprueft', 'ungeprüft'], ['offen', 'offen']].map(([k, t]) => html`<button aria-pressed=${filter === k} data-filter=${k} onClick=${() => setFilter(k)}>${t}</button>`)}
      </div>
      ${ctx.darf && html`<button class="primaer" onClick=${() => ctx.oeffne(typ, null, {}, typ === 'beleg')}>＋ ${typ === 'beleg' ? 'Beleg' : 'Angebot'}</button>`}
    </div>
    <div class="k-liste">
      ${liste.map((x) => html`<${EintragZeile} eintrag=${x} typ=${typ} gewerkName=${ctx.gewerkName.get(x.gewerk_id)}
        nachtrag=${typ === 'beleg' && nt.has(x.angebot_id)} onWahl=${(w) => ctx.oeffne(typ, w)} />`)}
      ${!liste.length && html`<p class="hinweis">Keine Einträge.</p>`}
    </div>
  </div>`;
}

function Einstellungen({ ctx }) {
  const { e, api, darf } = ctx;
  const [ok, setOk] = useState(false);
  const zuschuesse = neuSortiert(ctx.zuschuesse);
  const gewerke = [...ctx.gewerke].sort((a, b) => a.bereich.localeCompare(b.bereich) || a.name.localeCompare(b.name));
  return html`<div>
    <${Formular} titel="Budget und Rechenregeln" felder=${EINSTELLUNG_FELDER} wert=${e} nurLesen=${!darf}
      onSave=${async (d) => {
        for (const [schluessel, wert] of Object.entries(d)) if (wert !== e[schluessel]) await api.upsert('kosten_einstellungen', { schluessel, wert }, 'schluessel');
        setOk(true); ctx.neu();
      }} />
    ${ok && html`<p class="hinweis">Gespeichert.</p>`}
    <p class="hinweis klein">Reserve (Gesamtbudget minus Summe der Gewerk-Budgets): <b>${euroMitVorzeichen(ctx.r.gesamt.reserve)}</b></p>
    <h2 class="k-abschnitt">Zuschüsse erhalten</h2>
    <div class="karte k-zeilen k-zuschuesse">
      ${zuschuesse.map((z) => html`<button class="listenzeile" data-zuschuss=${z.id} onClick=${() => ctx.oeffne('zuschuss', z)}>
        <span class="flex1"><b>${formatEuro(Number(z.betrag))}</b><small class="hinweis">${z.datum ? datumDe(z.datum) : ''}${z.notiz ? ` · ${z.notiz}` : ''}</small></span>
        <span aria-hidden="true">›</span></button>`)}
      ${!zuschuesse.length && html`<p class="hinweis k-leer">Noch kein Zuschuss erhalten.</p>`}
    </div>
    ${darf && html`<button onClick=${() => ctx.oeffne('zuschuss', null)}>＋ Zuschuss</button>`}
    <h2 class="k-abschnitt">Gewerke</h2>
    <div class="karte k-zeilen">
      ${gewerke.map((g) => html`<button class="listenzeile" data-gewerk-zeile=${g.id} onClick=${() => ctx.oeffne('gewerk', g)}>
        <span class="flex1"><b>${g.name}</b><small class="hinweis">${g.bereich} · Budget ${formatEuro(Number(g.budget ?? 0))}${g.zur_verpflichtung ? ' · zur Verpflichtung' : ''}</small></span>
        <span aria-hidden="true">›</span></button>`)}
    </div>
    ${darf && html`<button onClick=${() => ctx.oeffne('gewerk', null)}>＋ Gewerk</button>`}
  </div>`;
}

function HinweisSeite({ ctx }) {
  const h = hinweise(ctx.r, { angebote: ctx.angebote, belege: ctx.belege, onedrive: ctx.onedrive }, ctx.heute);
  return html`<section class="karte k-hinweise">
    ${h.length ? html`<ul>${h.map((x) => html`<li class=${`k-h-${x.art}`}>
      ${x.gewerk_id ? html`<button class="link" onClick=${() => ctx.onGewerk({ id: x.gewerk_id })}>${x.text}</button>` : x.text}
      ${x.onedrive_id && ctx.darf && html` <button class="link" data-onedrive=${x.onedrive_id}
        onClick=${async () => { await ctx.api.onedriveErledigt(x.onedrive_id); ctx.neu(); }}>Erledigt</button>`}</li>`)}</ul>`
    : html`<p class="hinweis">Alles im grünen Bereich.</p>`}
  </section>`;
}

function DiagrammSeite({ ctx }) {
  return html`<div class="k-raster">
    <section class="karte k-diagramm"><h3>Gewerke</h3><${GewerkeListe} gewerke=${ctx.r.gewerke} onWahl=${ctx.onGewerk} /></section>
    <${BereicheDiagramm} bereiche=${ctx.r.bereiche} />
    <${AbflussDiagramm} abfluss=${abfluss(ctx.belege, ctx.heute)} budget=${ctx.r.gesamt.budget} />
    <section class="karte"><${Legende} /></section>
  </div>`;
}

function SteuerSeite({ ctx }) {
  const st = ctx.r.steuer;
  return html`<section class="karte">
    <table class="tabelle"><tbody>
      <tr><td>Lohnanteile (bezahlt)</td><td>${formatEuro(st.lohn)}</td></tr>
      <tr><td>davon Renovierung Bestand</td><td>${formatEuro(st.lohnBestand)}</td></tr>
      <tr><td>förderfähige Kosten</td><td>${formatEuro(st.foerder)}</td></tr>
    </tbody></table>
    <p class="hinweis klein">§35a gilt in der Regel nur für Arbeiten im bestehenden Haushalt, nicht für neue Wohnfläche – mit dem Steuerberater klären.</p>
  </section>`;
}

function VerpflichtungSeite({ ctx }) {
  const v = ctx.r.verpflichtung;
  const [fehler, setFehler] = useState('');
  const setze = async (b, wert) => {
    try { await ctx.api.update('kosten_belege', b.id, { zur_verpflichtung: wert }); ctx.neu(); }
    catch (err) { setFehler(`Hat nicht geklappt: ${err.message ?? err}`); }
  };
  return html`<div>
    <section class="karte">
      ${v.ziel > 0 ? html`
        <div class="k-fortschritt" role="img" aria-label=${`${Math.round(v.anteil * 100)} % erfüllt`}>
          <div style=${`width:${Math.min(100, v.anteil * 100)}%`}></div></div>
        <table class="tabelle"><tbody>
          <tr><td>Verpflichtung gegenüber ${ctx.e.name_eltern}</td><td>${formatEuro(v.ziel)}</td></tr>
          <tr><td>erfüllt (bezahlte Belege mit Haken)</td><td>${formatEuro(v.erfuellt)} (${Math.round(v.anteil * 100)} %)</td></tr>
          <tr><td>noch offen</td><td>${formatEuro(Math.max(0, v.ziel - v.erfuellt))}</td></tr>
        </tbody></table>` : html`<p class="hinweis">Keine Verpflichtung eingetragen (Kosten-Einstellungen).</p>`}
      <p class="hinweis klein">Welche Gewerke zählen, steht am Gewerk („zählt zur Ausbauverpflichtung“); ein Beleg kann davon abweichen.</p>
    </section>
    ${v.pruefen.length > 0 && html`<h2 class="k-abschnitt">Bitte prüfen</h2>
      <p class="hinweis">Zählen diese Belege zur Ausbauverpflichtung?</p>
      <div class="karte k-zeilen">
        ${v.pruefen.map((b) => html`<div class="listenzeile" data-pruefen-beleg=${b.id}>
          <span class="flex1"><b>${b.firma || '–'}</b><small class="hinweis">${b.datum ? datumDe(b.datum) : ''} · ${formatEuro(belegBetrag(b))}${ctx.gewerkName.get(b.gewerk_id) ? ` · ${ctx.gewerkName.get(b.gewerk_id)}` : ''}</small></span>
          ${ctx.darf && html`<button class="klein" onClick=${() => setze(b, true)}>Ja</button><button class="klein" onClick=${() => setze(b, false)}>Nein</button>`}
        </div>`)}
      </div>`}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
  </div>`;
}

function SimulationSeite({ ctx }) {
  const [sim, setSimState] = useState(simLesen);
  const setSim = (s) => { simSchreiben(s.verschiebungen.length || s.tipps.length ? s : null); setSimState(s); };
  const [f, setF] = useState({ von: '', nach: '', betrag: '' });
  const [fehler, setFehler] = useState('');
  const [frage, setFrage] = useState(null);
  const name = ctx.gewerkName;
  const optionen = [...ctx.gewerke].sort((a, b) => a.name.localeCompare(b.name));
  const s = simuliere(ctx.gewerke, sim);
  const rs = rechne({ gewerke: s.gewerke, angebote: ctx.angebote, belege: ctx.belege, einstellungen: ctx.e, abzuege: s.abzuege, zuschuesse: ctx.zuschuesse });
  const leer = !sim.verschiebungen.length && !sim.tipps.length;
  const verwerfen = () => setSim({ verschiebungen: [], tipps: [] });
  function verschieben() {
    const b = zahlLesen(f.betrag);
    if (!f.von || !f.nach || !b || Number.isNaN(b) || b <= 0) { setFehler('Von, nach und einen Betrag angeben.'); return; }
    if (f.von === f.nach) { setFehler('Von und nach sind gleich.'); return; }
    setFehler('');
    setSim({ ...sim, verschiebungen: [...sim.verschiebungen, { von: f.von, nach: f.nach, betrag: b }] });
    setF({ ...f, betrag: '' });
  }
  async function uebernehmen(aend) {
    setFrage(null);
    try {
      for (const a of aend) await ctx.api.update('kosten_gewerke', a.id, a.patch);
      verwerfen(); ctx.neu();
    } catch (err) { setFehler(`Übernehmen fehlgeschlagen: ${err.message ?? err}`); }
  }
  const auswahl = (n, wert) => html`<select name=${n} value=${wert} onChange=${(x) => setF({ ...f, [n]: x.target.value })}>
    <option value="">–</option>${optionen.map((g) => html`<option value=${g.id}>${g.name}</option>`)}</select>`;
  return html`<div>
    <section class="karte k-sim" data-simpanel>
      <p class="hinweis klein">Nur zum Ausprobieren – gespeichert wird erst mit „Budgets übernehmen“.</p>
      <div class="k-felder">
        <label class="k-feld"><span>Budget weg von</span>${auswahl('von', f.von)}</label>
        <label class="k-feld"><span>hin zu</span>${auswahl('nach', f.nach)}</label>
        <label class="k-feld"><span>Betrag (€)</span><input name="betrag" inputmode="decimal" value=${f.betrag} onInput=${(x) => setF({ ...f, betrag: x.target.value })} /></label>
      </div>
      <button onClick=${verschieben}>Verschieben</button>
      ${!leer && html`<ul class="k-schritte">
        ${sim.verschiebungen.map((v, i) => html`<li>${formatEuro(v.betrag)}: ${name.get(v.von)} → ${name.get(v.nach)}
          <button class="link" onClick=${() => setSim({ ...sim, verschiebungen: sim.verschiebungen.filter((_, j) => j !== i) })}>entfernen</button></li>`)}
        ${sim.tipps.map((t, i) => html`<li>Spartipp: ${t.titel ?? name.get(t.gewerk_id)} −${formatEuro(t.betrag)}
          <button class="link" onClick=${() => setSim({ ...sim, tipps: sim.tipps.filter((_, j) => j !== i) })}>entfernen</button></li>`)}
      </ul>`}
    </section>
    <section class="karte k-drei k-sim-ergebnis">
      <div><small>Offen jetzt</small><b>${euroMitVorzeichen(ctx.r.gesamt.offen)}</b></div>
      <div class=${rs.gesamt.offen < -0.5 ? 'negativ' : ''}><small>Offen mit Änderungen</small><b>${euroMitVorzeichen(rs.gesamt.offen)}</b></div>
      <div><small>Prognose</small><b>${formatEuro(rs.gesamt.prognose)}</b></div>
    </section>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <div class="knopfgitter klein">
      ${ctx.darf && html`<button class="primaer" data-uebernehmen disabled=${leer}
        onClick=${() => { const aend = budgetAenderungen(ctx.gewerke, s.gewerke); if (aend.length) setFrage(aend); else verwerfen(); }}>Budgets übernehmen</button>`}
      <button disabled=${leer} onClick=${verwerfen}>Verwerfen</button>
    </div>
    ${frage && html`<${Bestaetigung} titel=${`${frage.length} Budget${frage.length > 1 ? 's' : ''} ändern?`}
      text=${frage.map((a) => `${name.get(a.id)}: ${formatEuro(a.patch.budget)}`).join(' · ')}
      ja="Übernehmen" gefahr=${false} onAbbrechen=${() => setFrage(null)} onJa=${() => uebernehmen(frage)} />`}
  </div>`;
}

function SpartippsSeite({ ctx }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const letzte = [...ctx.tipps].sort((a, b) => `${b.erstellt_am}`.localeCompare(`${a.erstellt_am}`))[0];
  const ids = new Set(ctx.gewerke.map((g) => g.id));
  async function erstellen() {
    setLaeuft(true); setFehler('');
    try { await ctx.api.spartipps(spartippsAnfrage(ctx.r)); ctx.neu(); } catch (err) { setFehler(`Spartipps fehlgeschlagen: ${err.message ?? err}`); }
    setLaeuft(false);
  }
  const einsetzen = (t) => {
    const sim = simLesen();
    simSchreiben({ ...sim, tipps: [...sim.tipps, { gewerk_id: t.gewerk_id, betrag: Number(t.ersparnis), titel: t.titel }] });
    location.hash = '#/kosten?seite=simulation';
  };
  return html`<section class="karte k-tipps">
    ${letzte ? html`<p class="hinweis klein">Stand ${datumDe(letzte.erstellt_am)} · von Claude, bitte selbst prüfen.</p>
      <ol>${(letzte.tipps ?? []).map((t) => html`<li>
        <b>${t.titel}</b>${t.ersparnis ? html` <span class="k-plus">ca. ${formatEuro(Number(t.ersparnis))}</span>` : ''}
        <div>${t.begruendung}</div>
        ${t.gewerk_id && ids.has(t.gewerk_id) && Number(t.ersparnis) > 0 && html`<button class="link" onClick=${() => einsetzen(t)}>probeweise einsetzen</button>`}
      </li>`)}</ol>`
    : html`<p class="hinweis">Noch keine Spartipps erstellt.</p>`}
    ${ctx.darf && html`<button data-spartipps disabled=${laeuft} onClick=${erstellen}>${laeuft ? 'Claude denkt nach …' : letzte ? 'Neue Spartipps erstellen' : 'Spartipps erstellen'}</button>`}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
  </section>`;
}
