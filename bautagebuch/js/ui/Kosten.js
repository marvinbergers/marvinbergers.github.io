// Bereich „Kosten“: Übersicht mit Grafiken, Hinweisen und Spartipps; Gewerke, Angebote, Belege, Einstellungen.
// Lesen dürfen alle, schreiben nur, wer in erlaubte_nutzer.kosten = 'bearbeiten' hat (die Datenbank prüft das auch).
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad } from './hooks.js';
import { rechne, hinweise, abfluss, simuliere, budgetAenderungen, spartippsAnfrage, formatEuro, datumDe, einstellungen as leseEinst } from '../lib/kosten.js';
import { ToepfeDiagramm, BereicheDiagramm, GewerkeListe, AbflussDiagramm, Ampel, StufenBalken, Legende } from './KostenCharts.js';
import { Formular, angebotFelder, belegFelder, gewerkFelder, EINSTELLUNG_FELDER, dateiHochladen, DokumentKnopf, EintragZeile, parteiNamen, zahlLesen } from './KostenFormulare.js';

const BEREICHE_TABS = [['uebersicht', 'Übersicht'], ['gewerke', 'Gewerke'], ['angebote', 'Angebote'], ['belege', 'Belege'], ['einstellungen', 'Einstellungen']];
const LS = 'bautagebuch-kosten-tab';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const heuteIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const neuSortiert = (rows) => [...rows].sort((a, b) => `${b.datum ?? ''}`.localeCompare(`${a.datum ?? ''}`) || `${b.erstellt_am ?? ''}`.localeCompare(`${a.erstellt_am ?? ''}`));

export function KostenView({ heute = heuteIso() }) {
  const api = useApi();
  const [tab, setTabState] = useState(ls.get(LS) ?? 'uebersicht');
  const setTab = (t) => { ls.set(LS, t); setTabState(t); };
  const [sim, setSim] = useState({ aktiv: false, verschiebungen: [], tipps: [] });
  const [gewaehlt, setGewaehlt] = useState(null);

  const daten = useLoad(async (quelle) => {
    const [gewerke, angebote, belege, einst, tipps, nutzer] = await Promise.all([
      quelle.list('kosten_gewerke'), quelle.list('kosten_angebote'), quelle.list('kosten_belege'),
      quelle.list('kosten_einstellungen'), quelle.list('kosten_spartipps').catch(() => []), quelle.list('erlaubte_nutzer').catch(() => []),
    ]);
    const ich = nutzer.find((n) => `${n.email}`.toLowerCase() === `${quelle.me?.email}`.toLowerCase());
    return { gewerke, angebote, belege, einst, tipps, darf: ich?.kosten === 'bearbeiten' };
  });

  if (daten.loading) return html`<p class="hinweis">Lädt …</p>`;
  if (daten.error) return html`<div class="karte"><p>Kosten konnten nicht geladen werden.</p><p class="hinweis">${daten.error.message ?? ''}</p>
    <button onClick=${daten.reload}>Nochmal</button></div>`;
  const { gewerke, angebote, belege, einst, tipps, darf } = daten.data;
  const e = leseEinst(einst);
  const echt = rechne({ gewerke, angebote, belege, einstellungen: e });
  const s = sim.aktiv ? simuliere(gewerke, sim) : null;
  const r = s ? rechne({ gewerke: s.gewerke, angebote, belege, einstellungen: e, abzuege: s.abzuege }) : echt;
  const neu = () => daten.reload();
  const gewerkName = new Map(gewerke.map((g) => [g.id, g.name]));
  const ctx = { api, e, gewerke, angebote, belege, darf, gewerkName, neu };

  return html`<div class="kosten">
    <div class="k-kopf">
      <h2>Kosten</h2>
      ${!darf && html`<span class="k-chip">nur lesen</span>`}
      <span class="flex1"></span>
      ${tab === 'uebersicht' && html`<button aria-pressed=${sim.aktiv} data-sim onClick=${() => setSim(sim.aktiv ? { aktiv: false, verschiebungen: [], tipps: [] } : { ...sim, aktiv: true })}>
        Was wäre, wenn …</button>`}
    </div>
    <nav class="k-reiter" role="tablist">
      ${BEREICHE_TABS.map(([k, t]) => html`<button role="tab" aria-selected=${tab === k} data-tab=${k} onClick=${() => setTab(k)}>
        ${t}${k === 'belege' && r.gesamt.ungeprueft ? html` <span class="badge">${r.gesamt.ungeprueft}</span>` : ''}</button>`)}
    </nav>
    ${tab === 'uebersicht' && html`<${Uebersicht} ...${ctx} r=${r} echt=${echt} heute=${heute} tipps=${tipps} sim=${sim} setSim=${setSim}
      simGewerke=${s?.gewerke} onGewerk=${setGewaehlt} />`}
    ${tab === 'gewerke' && html`<${GewerkeSeite} ...${ctx} r=${r} onGewerk=${setGewaehlt} />`}
    ${tab === 'angebote' && html`<${EintragSeite} ...${ctx} typ="angebot" />`}
    ${tab === 'belege' && html`<${EintragSeite} ...${ctx} typ="beleg" />`}
    ${tab === 'einstellungen' && html`<${EinstellungenSeite} ...${ctx} r=${r} />`}
    ${gewaehlt && html`<${GewerkDetail} ...${ctx} g=${r.gewerke.find((x) => x.id === gewaehlt.id) ?? gewaehlt} onClose=${() => setGewaehlt(null)} />`}
  </div>`;
}

function Kennzahlen({ r, echt, sim }) {
  const g = r.gesamt;
  const diff = sim.aktiv ? g.frei - echt.gesamt.frei : 0;
  return html`<div class="k-kacheln">
    <div class="k-kachel"><span>Budget gesamt</span><b>${formatEuro(g.budget)}</b></div>
    <div class="k-kachel"><span>Prognose</span><b>${formatEuro(g.prognose)}</b><small>${g.budget ? `${Math.round(g.quote * 100)} % vom Budget` : ''}</small></div>
    <div class=${`k-kachel ${g.frei < 0 ? 'k-schlecht' : 'k-gut'}`} data-frei><span>${g.frei < 0 ? 'überplant' : 'noch frei'}</span>
      <b>${formatEuro(Math.abs(g.frei))}</b>${sim.aktiv && Math.abs(diff) > 0.5 ? html`<small>${diff > 0 ? '+' : '−'}${formatEuro(Math.abs(diff))} durch Was-wäre-wenn</small>` : ''}</div>
    <div class="k-kachel"><span>bezahlt</span><b>${formatEuro(g.bezahlt)}</b><small>abgerechnet ${formatEuro(g.ist)}</small></div>
  </div>`;
}

function Uebersicht({ api, e, gewerke, angebote, belege, darf, r, echt, heute, tipps, sim, setSim, simGewerke, onGewerk, neu }) {
  const h = hinweise(r, { angebote, belege }, heute);
  const [alleHinweise, setAlleHinweise] = useState(false);
  return html`<div>
    ${sim.aktiv && html`<${SimPanel} api=${api} e=${e} gewerke=${gewerke} simGewerke=${simGewerke} sim=${sim} setSim=${setSim} darf=${darf} neu=${neu} />`}
    <${Kennzahlen} r=${r} echt=${echt} sim=${sim} />
    ${!gewerke.length && html`<div class="karte"><p>Noch keine Kosten erfasst.</p>
      <p class="hinweis">Die Übernahme aus der bisherigen Excel-Datei läuft über das Werkzeug <code>tools/kosten/import-excel.mjs</code> auf dem PC. Gewerke lassen sich auch unter „Gewerke“ anlegen.</p></div>`}
    <div class="k-raster">
      <${ToepfeDiagramm} toepfe=${r.toepfe} />
      <section class="karte k-hinweise">
        <h3>Hinweise</h3>
        ${h.length ? html`<ul>${(alleHinweise ? h : h.slice(0, 6)).map((x) => html`<li class=${`k-h-${x.art}`}>
          ${x.gewerk_id ? html`<button class="link" onClick=${() => onGewerk({ id: x.gewerk_id })}>${x.text}</button>` : x.text}</li>`)}</ul>
          ${h.length > 6 && html`<button class="link" onClick=${() => setAlleHinweise(!alleHinweise)}>${alleHinweise ? 'weniger' : `alle ${h.length} zeigen`}</button>`}`
        : html`<p class="hinweis">Alles im grünen Bereich.</p>`}
      </section>
      <section class="karte k-diagramm">
        <h3>Gewerke – größte Abweichung zuerst</h3>
        <${GewerkeListe} gewerke=${r.gewerke} onWahl=${onGewerk} begrenzt=${8} />
        <${Legende} />
      </section>
      <${Spartipps} api=${api} anfrage=${() => spartippsAnfrage(echt)} tipps=${tipps} gewerke=${gewerke} darf=${darf} sim=${sim} setSim=${setSim} neu=${neu} e=${e} />
      <${AbflussDiagramm} abfluss=${abfluss(belege, heute)} budget=${r.gesamt.budget} />
      <${BereicheDiagramm} bereiche=${r.bereiche} />
      <section class="karte">
        <h3>Ausbauverpflichtung ${e.name_eltern}</h3>
        ${r.verpflichtung.ziel > 0 ? html`
          <div class="k-fortschritt" role="img" aria-label=${`${Math.round(r.verpflichtung.erfuellt * 100)} % erfüllt`}>
            <div style=${`width:${Math.min(100, r.verpflichtung.erfuellt * 100)}%`}></div></div>
          <table class="tabelle"><tbody>
            <tr><td>Verpflichtung</td><td>${formatEuro(r.verpflichtung.ziel)}</td></tr>
            <tr><td>von uns bezahlt</td><td>${formatEuro(r.verpflichtung.vonUns)} (${Math.round(r.verpflichtung.erfuellt * 100)} %)</td></tr>
            <tr><td>Prognose Anteil ${e.name_eltern}</td><td>${formatEuro(r.verpflichtung.prognose)}</td></tr>
            <tr><td>von ${e.name_eltern} selbst bezahlt</td><td>${formatEuro(r.verpflichtung.selbst)}</td></tr>
          </tbody></table>` : html`<p class="hinweis">Keine Verpflichtung eingetragen (Einstellungen).</p>`}
        <h3>Steuer und Förderung</h3>
        <table class="tabelle"><tbody>
          <tr><td>Lohnanteile (bezahlt)</td><td>${formatEuro(r.steuer.lohn)}</td></tr>
          <tr><td>davon Renovierung Bestand</td><td>${formatEuro(r.steuer.lohnBestand)}</td></tr>
          <tr><td>förderfähige Kosten</td><td>${formatEuro(r.steuer.foerder)}</td></tr>
        </tbody></table>
        <p class="hinweis klein">§35a gilt in der Regel nur für Arbeiten im bestehenden Haushalt, nicht für neue Wohnfläche – mit dem Steuerberater klären.</p>
      </section>
    </div>
  </div>`;
}

function SimPanel({ api, e, gewerke, simGewerke, sim, setSim, darf, neu }) {
  const parteien = parteiNamen(e);
  const [f, setF] = useState({ von: '', vonP: 'wir', nach: '', nachP: 'wir', betrag: '' });
  const [fehler, setFehler] = useState('');
  const name = new Map(gewerke.map((g) => [g.id, g.name]));
  const optionen = [...gewerke].sort((a, b) => a.name.localeCompare(b.name));
  function verschieben() {
    const b = zahlLesen(f.betrag);
    if (!f.von || !f.nach || !b || Number.isNaN(b) || b <= 0) { setFehler('Von, nach und einen Betrag angeben.'); return; }
    if (f.von === f.nach && f.vonP === f.nachP) { setFehler('Von und nach sind gleich.'); return; }
    setFehler('');
    setSim({ ...sim, verschiebungen: [...sim.verschiebungen, { von: { gewerk_id: f.von, partei: f.vonP }, nach: { gewerk_id: f.nach, partei: f.nachP }, betrag: b }] });
    setF({ ...f, betrag: '' });
  }
  async function uebernehmen() {
    const aend = budgetAenderungen(gewerke, simGewerke ?? gewerke);
    if (!aend.length) { setSim({ aktiv: false, verschiebungen: [], tipps: [] }); return; }
    if (!confirm(`${aend.length} Budget${aend.length > 1 ? 's' : ''} ändern?`)) return;
    try {
      for (const a of aend) await api.update('kosten_gewerke', a.id, a.patch);
      setSim({ aktiv: false, verschiebungen: [], tipps: [] });
      neu();
    } catch (err) { setFehler(`Übernehmen fehlgeschlagen: ${err.message ?? err}`); }
  }
  const leer = !sim.verschiebungen.length && !sim.tipps.length;
  return html`<section class="karte k-sim" data-simpanel>
    <h3>Was wäre, wenn …</h3>
    <p class="hinweis klein">Nur zum Ausprobieren – gespeichert wird erst mit „übernehmen“.</p>
    <div class="k-felder">
      <label class="k-feld"><span>Budget weg von</span><select name="von" value=${f.von} onChange=${(x) => setF({ ...f, von: x.target.value })}>
        <option value="">–</option>${optionen.map((g) => html`<option value=${g.id}>${g.name}</option>`)}</select></label>
      <label class="k-feld"><span>Partei</span><select name="vonP" value=${f.vonP} onChange=${(x) => setF({ ...f, vonP: x.target.value })}>
        ${Object.entries(parteien).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      <label class="k-feld"><span>hin zu</span><select name="nach" value=${f.nach} onChange=${(x) => setF({ ...f, nach: x.target.value })}>
        <option value="">–</option>${optionen.map((g) => html`<option value=${g.id}>${g.name}</option>`)}</select></label>
      <label class="k-feld"><span>Partei</span><select name="nachP" value=${f.nachP} onChange=${(x) => setF({ ...f, nachP: x.target.value })}>
        ${Object.entries(parteien).map(([k, t]) => html`<option value=${k}>${t}</option>`)}</select></label>
      <label class="k-feld"><span>Betrag (€)</span><input name="betrag" inputmode="decimal" value=${f.betrag} onInput=${(x) => setF({ ...f, betrag: x.target.value })} /></label>
    </div>
    <button onClick=${verschieben}>Verschieben</button>
    ${!leer && html`<ul class="k-schritte">
      ${sim.verschiebungen.map((v, i) => html`<li>${formatEuro(v.betrag)}: ${name.get(v.von.gewerk_id)} (${parteien[v.von.partei]}) → ${name.get(v.nach.gewerk_id)} (${parteien[v.nach.partei]})
        <button class="link" onClick=${() => setSim({ ...sim, verschiebungen: sim.verschiebungen.filter((_, j) => j !== i) })}>entfernen</button></li>`)}
      ${sim.tipps.map((t, i) => html`<li>Spartipp: ${t.titel ?? name.get(t.gewerk_id)} −${formatEuro(t.betrag)}
        <button class="link" onClick=${() => setSim({ ...sim, tipps: sim.tipps.filter((_, j) => j !== i) })}>entfernen</button></li>`)}
    </ul>`}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <div class="knopfgitter klein">
      ${darf && html`<button class="primaer" data-uebernehmen disabled=${leer} onClick=${uebernehmen}>Budgets übernehmen</button>`}
      <button onClick=${() => setSim({ aktiv: false, verschiebungen: [], tipps: [] })}>Verwerfen</button>
    </div>
  </section>`;
}

function Spartipps({ api, anfrage, tipps, gewerke, darf, sim, setSim, neu }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const letzte = [...tipps].sort((a, b) => `${b.erstellt_am}`.localeCompare(`${a.erstellt_am}`))[0];
  const ids = new Set(gewerke.map((g) => g.id));
  async function erstellen() {
    setLaeuft(true); setFehler('');
    try { await api.spartipps(anfrage()); neu(); } catch (err) { setFehler(`Spartipps fehlgeschlagen: ${err.message ?? err}`); }
    setLaeuft(false);
  }
  const einsetzen = (t) => setSim({ ...sim, aktiv: true, tipps: [...sim.tipps, { gewerk_id: t.gewerk_id, partei: t.partei ?? 'gemeinsam', betrag: Number(t.ersparnis), titel: t.titel }] });
  return html`<section class="karte k-tipps">
    <h3>Spartipps</h3>
    ${letzte ? html`<p class="hinweis klein">Stand ${datumDe(letzte.erstellt_am)} · von Claude, bitte selbst prüfen.</p>
      <ol>${(letzte.tipps ?? []).map((t) => html`<li>
        <b>${t.titel}</b>${t.ersparnis ? html` <span class="k-plus">ca. ${formatEuro(Number(t.ersparnis))}</span>` : ''}
        <div>${t.begruendung}</div>
        ${t.gewerk_id && ids.has(t.gewerk_id) && Number(t.ersparnis) > 0 && html`<button class="link" onClick=${() => einsetzen(t)}>probeweise einsetzen</button>`}
      </li>`)}</ol>`
    : html`<p class="hinweis">Noch keine Spartipps erstellt.</p>`}
    ${darf && html`<button data-spartipps disabled=${laeuft} onClick=${erstellen}>${laeuft ? 'Claude denkt nach …' : letzte ? 'Neue Spartipps erstellen' : 'Spartipps erstellen'}</button>`}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
  </section>`;
}

function GewerkeSeite({ api, e, darf, r, onGewerk, neu }) {
  const [neuOffen, setNeuOffen] = useState(false);
  return html`<div>
    ${darf && !neuOffen && html`<button onClick=${() => setNeuOffen(true)}>+ Gewerk</button>`}
    ${neuOffen && html`<${Formular} titel="Neues Gewerk" felder=${gewerkFelder(e)} wert=${{ bereich: 'Ausbau' }}
      onSave=${async (d) => { await api.insert('kosten_gewerke', { ...d, budget_wir: d.budget_wir ?? 0, budget_eltern: d.budget_eltern ?? 0, budget_gemeinsam: d.budget_gemeinsam ?? 0 }); setNeuOffen(false); neu(); }}
      onCancel=${() => setNeuOffen(false)} />`}
    <section class="karte k-diagramm">
      <${Legende} />
      <${GewerkeListe} gewerke=${r.gewerke} onWahl=${onGewerk} />
      ${!r.gewerke.length && html`<p class="hinweis">Noch keine Gewerke.</p>`}
    </section>
  </div>`;
}

function GewerkDetail({ api, e, angebote, belege, darf, g, gewerke, onClose, neu }) {
  const [bearbeiten, setBearbeiten] = useState(false);
  const roh = gewerke.find((x) => x.id === g.id);
  if (!roh) return null;
  const parteien = parteiNamen(e);
  const an = angebote.filter((a) => a.gewerk_id === g.id);
  const be = belege.filter((b) => b.gewerk_id === g.id);
  return html`<div class="dialog karte k-detail" role="dialog" aria-label=${roh.name}>
    <div class="zeile"><h3>${roh.name}</h3><button onClick=${onClose} aria-label="Schließen">✕</button></div>
    <p class="hinweis klein">${roh.bereich}${roh.din276 ? ` · DIN 276: ${roh.din276}` : ''}${roh.eigenleistung ? ' · Eigenleistung' : ''}</p>
    ${g.seiten && html`<${Ampel} wert=${g.ampel} />
    <${StufenBalken} stufen=${g.stufen} budget=${g.budget} prognose=${g.prognose} max=${Math.max(g.budget, g.prognose)} name=${roh.name} />
    <table class="tabelle k-seiten"><thead><tr><th></th><th>${parteien.wir}</th><th>${parteien.eltern}</th></tr></thead><tbody>
      ${[['Budget', 'budget'], ['Prognose', 'prognose'], ['beauftragt', 'vergeben'], ['abgerechnet', 'ist'], ['bezahlt', 'bezahlt']].map(([t, k]) => html`<tr>
        <td>${t}</td><td>${formatEuro(g.seiten.wir[k])}</td><td>${formatEuro(g.seiten.eltern[k])}</td></tr>`)}
    </tbody></table>`}
    ${roh.notiz && html`<p class="hinweis klein">${roh.notiz}</p>`}
    ${bearbeiten
      ? html`<${Formular} felder=${gewerkFelder(e)} wert=${roh}
          onSave=${async (d) => { await api.update('kosten_gewerke', roh.id, { ...d, budget_wir: d.budget_wir ?? 0, budget_eltern: d.budget_eltern ?? 0, budget_gemeinsam: d.budget_gemeinsam ?? 0 }); setBearbeiten(false); neu(); }}
          onCancel=${() => setBearbeiten(false)}
          onDelete=${an.length || be.length ? null : async () => { await api.softDelete('kosten_gewerke', roh.id); onClose(); neu(); }} />`
      : darf && html`<button onClick=${() => setBearbeiten(true)}>Budget / Gewerk bearbeiten</button>`}
    <h4>Angebote (${an.length})</h4>
    ${an.map((a) => html`<div class="k-mini">${a.firma} · ${a.status} · <b>${formatEuro(Number(a.betrag))}</b> ${a.dokument_key && html`<${DokumentKnopf} api=${api} eintrag=${a} />`}</div>`)}
    <h4>Belege (${be.length})</h4>
    ${be.map((b) => html`<div class="k-mini">${b.datum ? datumDe(b.datum) : ''} ${b.firma} · <b>${formatEuro(Number(b.betrag))}</b>${b.bezahlt_am ? ' · bezahlt' : ''} ${b.dokument_key && html`<${DokumentKnopf} api=${api} eintrag=${b} />`}</div>`)}
  </div>`;
}

function EintragSeite({ api, e, gewerke, angebote, belege, darf, gewerkName, typ, neu }) {
  const [filter, setFilter] = useState('alle');
  const [offen, setOffen] = useState(null); // Eintrag oder 'neu'
  const [datei, setDatei] = useState(null);
  const tabelle = typ === 'beleg' ? 'kosten_belege' : 'kosten_angebote';
  const quelle = typ === 'beleg' ? belege : angebote;
  const liste = neuSortiert(quelle).filter((x) => filter === 'alle' || (filter === 'ungeprueft' && !x.geprueft)
    || (filter === 'offen' && (typ === 'beleg' ? !x.bezahlt_am : ['Angebot', 'Vergleichsangebot', 'Nachtrag offen'].includes(x.status))));
  const felder = typ === 'beleg' ? belegFelder(gewerke, e, angebote) : angebotFelder(gewerke, e);
  const titel = typ === 'beleg' ? 'Beleg' : 'Angebot';
  async function speichern(d) {
    let doc = {};
    if (datei) doc = await dateiHochladen(api, datei);
    if (offen === 'neu') await api.insert(tabelle, { ...d, ...doc });
    else await api.update(tabelle, offen.id, { ...d, ...doc });
    setOffen(null); setDatei(null); neu();
  }
  const dateiFeld = darf && html`<label class="k-feld breit"><span>${offen?.dokument_key ? 'Dokument ersetzen' : 'Dokument (PDF oder Foto)'}</span>
    <input type="file" name="datei" accept="application/pdf,image/*" onChange=${(x) => setDatei(x.target.files?.[0] ?? null)} /></label>`;
  return html`<div>
    <div class="zeile k-filter">
      <div class="knopfgitter klein">
        ${[['alle', 'alle'], ['ungeprueft', 'ungeprüft'], ['offen', 'offen']].map(([k, t]) => html`<button aria-pressed=${filter === k} data-filter=${k} onClick=${() => setFilter(k)}>${t}</button>`)}
      </div>
      ${darf && !offen && html`<button class="primaer" data-neu onClick=${() => { setDatei(null); setOffen('neu'); }}>+ ${titel}</button>`}
    </div>
    ${offen && html`<${Formular} key=${offen === 'neu' ? 'neu' : offen.id} titel=${offen === 'neu' ? (typ === 'beleg' ? 'Neuer Beleg' : 'Neues Angebot') : titel}
      felder=${felder} nurLesen=${!darf}
      wert=${offen === 'neu' ? (typ === 'beleg' ? { art: 'Rechnung', partei: 'gemeinsam', bezahlt_von: 'wir', datum: heuteIso(), geprueft: true } : { status: 'Angebot', partei: 'gemeinsam', datum: heuteIso(), geprueft: true }) : offen}
      extra=${html`${offen !== 'neu' && html`<${DokumentKnopf} api=${api} eintrag=${offen} />`}${dateiFeld}`}
      onSave=${speichern} onCancel=${() => { setOffen(null); setDatei(null); }}
      onDelete=${offen !== 'neu' ? async () => { await api.softDelete(tabelle, offen.id); setOffen(null); neu(); } : null} />`}
    ${darf && offen && offen !== 'neu' && !offen.geprueft && html`<button data-pruefen onClick=${async () => { await api.update(tabelle, offen.id, { geprueft: true }); setOffen(null); neu(); }}>Als geprüft markieren</button>`}
    <div class="k-liste">
      ${liste.map((x) => html`<${EintragZeile} eintrag=${x} typ=${typ} e=${e} gewerkName=${gewerkName.get(x.gewerk_id)} onWahl=${(w) => { setDatei(null); setOffen(w); }} />`)}
      ${!liste.length && html`<p class="hinweis">Keine Einträge.</p>`}
    </div>
  </div>`;
}

function EinstellungenSeite({ api, e, darf, r, neu }) {
  const [ok, setOk] = useState(false);
  return html`<div>
    <${Formular} titel="Budget und Rechenregeln" felder=${EINSTELLUNG_FELDER} wert=${e} nurLesen=${!darf}
      onSave=${async (d) => {
        for (const [schluessel, wert] of Object.entries(d)) if (wert !== e[schluessel]) await api.upsert('kosten_einstellungen', { schluessel, wert }, 'schluessel');
        setOk(true); neu();
      }} />
    ${ok && html`<p class="hinweis">Gespeichert.</p>`}
    <p class="hinweis klein">Anteil ${e.name_wir} an gemeinsamen Kosten: ${Math.round((e.flaeche_wir / ((e.flaeche_wir + e.flaeche_eltern) || 1)) * 1000) / 10} %.
      Summe der Töpfe: ${formatEuro(e.topf_wir + e.topf_eltern + e.topf_erwerb)}, Reserve: ${formatEuro(r.toepfe.find((t) => t.key === 'reserve')?.budget ?? 0)}.</p>
  </div>`;
}
