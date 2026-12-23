// Bereich „Kosten“: Übersicht mit großer Zahl, Finanzierung, Gewerken mit Ampel, Listenzeilen zu den Unterseiten.
// Lesen dürfen alle, schreiben nur, wer in erlaubte_nutzer.kosten = 'bearbeiten' hat (die Datenbank prüft das auch).
// Unterseiten laufen über #/kosten?seite=…; die Seite wird bei jedem Wechsel neu aufgebaut.
import { html } from '../vendor/htm.js';
import { useState, useEffect } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad } from './hooks.js';
import { Seitenkopf } from './Seitenkopf.js';
import { Symbol } from './symbole.js';
import { rechne, hinweise, formatEuro, datumDe, belegBetrag, einstellungen as leseEinst } from '../lib/kosten.js';
import { GewerkeListe } from './KostenCharts.js';
import { GewerkBlatt } from './KostenGewerk.js';
import { neuSortiert, euroMitVorzeichen } from './KostenFormulare.js';
import { KostenSeite, istKostenSeite } from './KostenSeiten.js';
import { KostenFormBlatt } from './KostenEintrag.js';

const heuteIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const param = (n) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(n);

export function KostenView({ heute = heuteIso() }) {
  const api = useApi();
  const [gewaehlt, setGewaehlt] = useState(() => param('gewerk')); // ?gewerk=<id> kommt aus der Gewerke-Übersicht
  // Offenes Formular-Pop-up: { art, eintrag | id, vorgabe, fotoZuerst }. Aus „Zuletzt“ kommt ?beleg=<id>.
  const [formular, setFormular] = useState(() => (param('beleg') ? { art: 'beleg', id: param('beleg') } : null));
  const seite = param('seite');

  const daten = useLoad(async (quelle) => {
    const [gewerke, angebote, belege, einst, zuschuesse, tipps, nutzer, onedrive] = await Promise.all([
      quelle.list('kosten_gewerke'), quelle.list('kosten_angebote'), quelle.list('kosten_belege'), quelle.list('kosten_einstellungen'),
      quelle.list('kosten_zuschuesse').catch(() => []), quelle.list('kosten_spartipps').catch(() => []), quelle.list('erlaubte_nutzer').catch(() => []),
      Promise.resolve(api.onedriveStand?.()).catch(() => null),
    ]);
    const ich = nutzer.find((n) => `${n.email}`.toLowerCase() === `${quelle.me?.email}`.toLowerCase());
    return { gewerke, angebote, belege, einst, zuschuesse, tipps, onedrive, darf: ich?.kosten === 'bearbeiten' };
  });

  if (daten.loading) return html`<div class="kosten"><${Seitenkopf} titel="Kosten" bereich="kosten" /><p class="hinweis">Lädt …</p></div>`;
  if (daten.error) return html`<div class="kosten"><${Seitenkopf} titel="Kosten" bereich="kosten" />
    <div class="karte"><p>Kosten konnten nicht geladen werden.</p><p class="hinweis">${daten.error.message ?? ''}</p>
    <button onClick=${daten.reload}>Nochmal</button></div></div>`;
  const { gewerke, angebote, belege, einst, zuschuesse, tipps, onedrive, darf } = daten.data;
  const e = leseEinst(einst);
  const r = rechne({ gewerke, angebote, belege, einstellungen: e, zuschuesse });
  const ctx = { api, e, r, gewerke, angebote, belege, zuschuesse, tipps, onedrive, darf, heute, seite, neu: daten.reload,
    gewerkName: new Map(gewerke.map((g) => [g.id, g.name])), onGewerk: (g) => setGewaehlt(g.id),
    oeffne: (art, eintrag = null, vorgabe = {}, fotoZuerst = false) => setFormular({ art, eintrag, vorgabe, fotoZuerst }) };
  ctx.onNeuerBeleg = () => ctx.oeffne('beleg', null, {}, true);

  const g = gewaehlt && r.gewerke.find((x) => x.id === gewaehlt);
  const quelle = { beleg: belege, angebot: angebote, gewerk: gewerke, zuschuss: zuschuesse };
  const fEintrag = formular?.id ? quelle[formular.art]?.find((x) => x.id === formular.id) : formular?.eintrag;
  const fOffen = formular && (!formular.id || fEintrag);
  return html`<div class="kosten">
    ${istKostenSeite(seite) ? html`<${KostenSeite} ctx=${ctx} />` : html`<${Uebersicht} ctx=${ctx} />`}
    ${g && html`<${GewerkBlatt} key=${g.id} g=${g} ctx=${ctx} onClose=${() => setGewaehlt(null)}
      onEintrag=${(art, x) => ctx.oeffne(art, x)} onNeu=${(art, gid) => ctx.oeffne(art, null, { gewerk_id: gid }, art === 'beleg')}
      onBearbeiten=${(roh) => ctx.oeffne('gewerk', roh)} />`}
    ${fOffen && html`<${KostenFormBlatt} key=${`${formular.art}-${fEintrag?.id ?? 'neu'}`} ctx=${ctx} art=${formular.art} eintrag=${fEintrag ?? null}
      vorgabe=${formular.vorgabe ?? {}} fotoZuerst=${!!formular.fotoZuerst} onClose=${() => setFormular(null)} />`}
  </div>`;
}

function Uebersicht({ ctx }) {
  const { r, belege, angebote, darf, heute } = ctx;
  const g = r.gesamt;
  const h = hinweise(r, { angebote, belege, onedrive: ctx.onedrive }, heute);
  const ungBelege = belege.filter((b) => !b.geprueft).length;
  const ungAngebote = angebote.filter((a) => !a.geprueft).length;
  return html`<div class="k-uebersicht">
    <${Seitenkopf} titel="Kosten" bereich="kosten">${!darf && html`<span class="k-chip">nur lesen</span>`}<//>
    <div class="spalten"><${GrosseZahl} g=${g} /><${Finanzierung} f=${r.finanzierung} /></div>
    ${h.length > 0 && html`<a class="karte k-warnung" href="#/kosten?seite=hinweise">
      <span class="k-warnung-zeichen" aria-hidden="true">!</span>
      <span class="flex1">${h[0].text}${h.length > 1 && html`<small>${h.length - 1} weitere Hinweise</small>`}</span>
      <span aria-hidden="true">›</span></a>`}
    ${!ctx.gewerke.length && html`<div class="karte"><p>Noch keine Kosten erfasst.</p>
      <p class="hinweis">Gewerke legst du unter „Kosten-Einstellungen“ an.</p></div>`}
    <div class="spalten">
    <div><h2 class="k-abschnitt">Gewerke</h2>
    <section class="karte k-gewerke-karte"><${GewerkeListe} gewerke=${r.gewerke} onWahl=${ctx.onGewerk} /></section></div>
    <div>
    <h2 class="k-abschnitt">Verwaltung</h2>
    <div class="karte k-zeilen">
      <${Zeile} seite="belege" titel="Alle Belege" unter=${ungBelege ? `${ungBelege} ungeprüft` : `${belege.length} Belege`} warn=${ungBelege > 0} />
      <${Zeile} seite="angebote" titel="Alle Angebote" unter=${ungAngebote ? `${ungAngebote} ungeprüft` : `${angebote.length} Angebote`} warn=${ungAngebote > 0} />
      <${Zeile} seite="einstellungen" titel="Kosten-Einstellungen" unter="Budget, Zuschuss, Gewerke" />
    </div>
    <h2 class="k-abschnitt">Auswertungen</h2>
    <div class="karte k-zeilen">
      <${Zeile} seite="diagramm" titel="Diagramm nach Gewerk" />
      <${Zeile} seite="steuer" titel="Steuer & Förderung" />
      <${Zeile} seite="verpflichtung" titel="Ausbauverpflichtung"
        unter=${r.verpflichtung.ziel > 0 ? `${Math.round(r.verpflichtung.anteil * 100)} % erfüllt` : ''} />
      <${Zeile} seite="simulation" titel="Was wäre, wenn …" />
      <${Zeile} seite="spartipps" titel="Spartipps" />
    </div>
    <${Zuletzt} ctx=${ctx} />
    </div></div>
    ${darf && html`<button class="fab breit primaer neuer-beleg" onClick=${ctx.onNeuerBeleg}>＋ Beleg</button>`}
  </div>`;
}

function Zeile({ seite, titel, unter = '', warn = false }) {
  return html`<a class="listenzeile" href=${`#/kosten?seite=${seite}`}>
    <span class="flex1"><b>${titel}</b>${unter && html`<small class=${warn ? 'k-warn' : 'hinweis'}>${unter}</small>`}</span>
    <span aria-hidden="true">›</span></a>`;
}

function GrosseZahl({ g }) {
  const skala = Math.max(g.budget, g.prognose, 1);
  const pct = (v) => `${Math.max(0, Math.min(100, (v / skala) * 100))}%`;
  return html`<section class="karte k-gross">
    <span class="hinweis">Ausgegeben</span>
    <b class="k-zahl">${formatEuro(g.bezahlt)}</b>
    <div class="k-fortschritt2" role="img" aria-label=${`bezahlt ${formatEuro(g.bezahlt)}, Prognose ${formatEuro(g.prognose)}, Budget ${formatEuro(g.budget)}`}>
      <div class="k-prognose" style=${`width:${pct(g.prognose)}`}></div>
      <div class="k-bezahlt" style=${`width:${pct(g.bezahlt)}`}></div>
      ${g.budget > 0 && html`<div class="k-budgetlinie" style=${`left:${pct(g.budget)}`}></div>`}
    </div>
    <div class="k-drei">
      <div data-wert="budget"><small>Budget</small><b>${formatEuro(g.budget)}</b></div>
      <div data-wert="prognose"><small>Prognose</small><b>${formatEuro(g.prognose)}</b></div>
      <div data-wert="offen" class=${g.offen < -0.5 ? 'negativ' : ''}><small>Offen</small><b>${euroMitVorzeichen(g.offen)}</b></div>
    </div>
    ${g.optional?.anzahl > 0 && html`<p class="k-optional"><span>Optional / später</span>
      <b>${formatEuro(g.optional.betrag)}</b><small class="hinweis">${g.optional.anzahl} ${g.optional.anzahl === 1 ? 'Gewerk' : 'Gewerke'}, nicht in der Prognose</small></p>`}
  </section>`;
}

function Finanzierung({ f }) {
  return html`<section class="karte k-finanzierung">
    <h3>Finanzierung</h3>
    <div class="k-drei">
      <div><small>Eigenes Budget</small><b>${formatEuro(f.eigen)}</b></div>
      <div><small>Möglicher Zuschuss</small><b>${formatEuro(f.moeglich)}</b></div>
      <div><small>Erhalten</small><b>${formatEuro(f.erhalten)}</b></div>
    </div>
    ${f.deckt > 0 && html`<p class="k-deckt">Zuschuss könnte bis ${formatEuro(f.deckt)} decken.</p>`}
  </section>`;
}

const BILD = /\.(jpe?g|png|webp|heic|heif|gif)$/i;

/** Mini-Vorschau: bei Bildern das Bild selbst, sonst ein Symbol. */
export function BelegVorschau({ api, beleg }) {
  const bild = !!beleg.dokument_key && BILD.test(beleg.dokument_name ?? beleg.dokument_key);
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!bild) return undefined;
    let aktiv = true;
    Promise.resolve(api?.url?.(beleg.dokument_key)).then((u) => { if (aktiv && u) setUrl(u); }).catch(() => {});
    return () => { aktiv = false; };
  }, [beleg.dokument_key]);
  if (bild && url) return html`<img class="k-vorschau" src=${url} alt="" />`;
  return html`<span class="k-vorschau" aria-hidden="true"><${Symbol} name=${beleg.dokument_key ? 'dokument' : 'beleg'} size=${20} /></span>`;
}

function Zuletzt({ ctx }) {
  const liste = neuSortiert(ctx.belege).slice(0, 5);
  if (!liste.length) return null;
  return html`<h2 class="k-abschnitt">Zuletzt</h2>
    <div class="karte k-zuletzt">
      ${liste.map((b) => html`<a class="k-zuletzt-zeile" data-beleg=${b.id} href=${`#/kosten?seite=belege&beleg=${b.id}`}>
        <${BelegVorschau} api=${ctx.api} beleg=${b} />
        <span class="flex1"><b>${b.firma || '–'}</b><small class="hinweis">${b.datum ? datumDe(b.datum) : ''}${ctx.gewerkName.get(b.gewerk_id) ? ` · ${ctx.gewerkName.get(b.gewerk_id)}` : ''}</small></span>
        <span class="k-zuletzt-rechts"><b>${formatEuro(belegBetrag(b))}</b>${!b.geprueft && html`<span class="k-chip warn">ungeprüft</span>`}</span>
      </a>`)}
    </div>`;
}
