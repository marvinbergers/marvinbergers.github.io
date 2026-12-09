// Startbildschirm: Grundriss der zuletzt benutzten Etage → Raum → Wand → Fotos.
import { html } from '../vendor/htm.js';
import { useState, useEffect, useRef } from '../vendor/preact.js';
import { Symbol } from './symbole.js';
import { KopfRechts } from './Seitenkopf.js';
import { useApi } from '../data/api.js';
import { useLoad, useUrls, sortiert, useZurueck } from './hooks.js';
import { FloorPlan } from './FloorPlan.js';
import { StellePanel } from './StellePanel.js';
import { pickEtage } from '../lib/filter.js';
import { wandTitel } from '../data/actions.js';
import { useCapture } from './capture.js';
import { Blatt } from './Blatt.js';
import { ShareDialog, shareFotos, blobLoader } from './Share.js';
import { Checkliste, checklisten } from './Checkliste.js';
import { auswahlGewerke } from '../lib/zeitplan.js';
import { FotoAnsicht } from './FotoAnsicht.js';

const LS = 'bautagebuch-etage';
const ls = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

export function GrundrissView() {
  const api = useApi();
  const [etageId, setEtageId] = useState(ls.get(LS));
  const [filter, setFilter] = useState({ gewerk_id: '', phase_id: '' });
  const [menueOffen, setMenueOffen] = useState(false);
  const [bestand, setBestand] = useState(false);
  const [raum, setRaum] = useState(null);
  const [wand, setWand] = useState(null); // { seite: 'wand', kante } | { seite: 'boden'|'decke' }
  const zuRaum = useZurueck(!!raum, () => { setRaum(null); setWand(null); });
  const reloadRef = { current: () => {} };
  const capture = useCapture(api, { onSaved: () => reloadRef.current() });

  const basis = useLoad(async (quelle) => {
    const [etagen, gewerke, phasen, einstellungen] = await Promise.all([quelle.list('etagen'), quelle.list('kosten_gewerke'), quelle.list('phasen'), quelle.list('einstellungen')]);
    return { etagen: sortiert(etagen), gewerke: sortiert(gewerke), phasen: sortiert(phasen), listen: checklisten(einstellungen) };
  });
  const etage = pickEtage(basis.data?.etagen ?? [], etageId);
  const daten = useLoad(async (quelle) => {
    if (!etage) return { stellen: [], raeume: [], fotos: [] };
    const [stellen, raeume, fotos] = await Promise.all([
      quelle.list('stellen', { etage_id: etage.id }), quelle.list('raeume', { etage_id: etage.id }), quelle.list('fotos'),
    ]);
    return { stellen, raeume, fotos };
  }, [etage?.id]);
  const urls = useUrls(api, [etage?.plan_key, etage?.bestand_key]);
  reloadRef.current = daten.reload;

  if (basis.loading) return html`<p class="hinweis">Lädt …</p>`;
  if (!etage) return html`<div>
    <div class="grundriss-kopf"><span class="flex1"></span><button class="schnellfoto primaer" aria-label="Schnellfoto" onClick=${() => capture.quick()}>📷</button></div>
    ${basis.error
      ? html`<div class="karte"><p>Keine Verbindung und noch keine gespeicherten Daten auf diesem Gerät.</p><p class="hinweis">Schnellfotos gehen trotzdem – sie werden hochgeladen, sobald wieder Netz da ist.</p></div>`
      : html`<div class="karte"><h2>Willkommen</h2><p>Es ist noch keine Etage angelegt.</p><a class="btn" href="#/einrichtung?seite=etagen">Zu den Einstellungen</a></div>`}
    ${capture.overlay}</div>`;

  const { stellen = [], raeume = [], fotos = [] } = daten.data ?? {};
  const passt = (f) => (!filter.gewerk_id || f.gewerk_id === filter.gewerk_id) && (!filter.phase_id || f.phase_id === filter.phase_id);
  const gefiltert = !!(filter.gewerk_id || filter.phase_id);
  const stelleVon = new Map(stellen.map((s) => [s.id, s]));
  const raumZahlen = {}; const wandZahlen = {};
  for (const f of fotos) {
    const s = stelleVon.get(f.stelle_id);
    if (!s?.raum_id || !passt(f)) continue;
    raumZahlen[s.raum_id] = (raumZahlen[s.raum_id] ?? 0) + 1;
    if (raum && s.raum_id === raum.id) { const k = s.seite === 'wand' ? `wand:${s.kante}` : s.seite; wandZahlen[k] = (wandZahlen[k] ?? 0) + 1; }
  }
  const gedimmt = new Set(gefiltert ? raeume.filter((r) => !raumZahlen[r.id]).map((r) => r.id) : []);
  const wechsel = (id) => { ls.set(LS, id); setEtageId(id); setRaum(null); setWand(null); };
  const aktuellerRaum = raum ? raeume.find((r) => r.id === raum.id) ?? raum : null;
  const wandStelle = aktuellerRaum && wand ? stellen.find((s) => s.raum_id === aktuellerRaum.id && s.seite === wand.seite && (s.kante ?? null) === (wand.kante ?? null)) : null;
  const wandFotos = wandStelle ? fotos.filter((f) => f.stelle_id === wandStelle.id) : [];

  const kopf = html`
    <select class="pille etage" aria-label="Etage" value=${etage.id} onChange=${(e) => wechsel(e.target.value)}>
      ${basis.data.etagen.map((e) => html`<option value=${e.id}>${e.name}</option>`)}
    </select>
    <div class="pille werkzeuge">
      <button class="filter-knopf" aria-label="Filter" aria-expanded=${menueOffen} aria-pressed=${gefiltert}
        onClick=${() => setMenueOffen(!menueOffen)}><${Symbol} name="filter" /></button>
      ${etage.bestand_key && html`<button class="bestand-schalter" aria-label="Bestandsplan" aria-pressed=${bestand}
        onClick=${() => setBestand(!bestand)}><${Symbol} name="bestand" /></button>`}
      ${menueOffen && html`<${FilterMenue} filter=${filter} gewerke=${auswahlGewerke(basis.data.gewerke, [filter.gewerk_id])} phasen=${basis.data.phasen}
        onWahl=${setFilter} onClose=${() => setMenueOffen(false)} />`}
    </div>
    <span class="flex1"></span>
    <${KopfRechts} bereich="grundriss" />`;

  const ohneFlaechen = raeume.length > 0 && !raeume.some((r) => r.ecken?.length >= 3);

  return html`<div>
    <${FloorPlan} etage=${etage} planUrl=${urls[etage.plan_key]} bestandUrl=${urls[etage.bestand_key]}
      raeume=${raeume} raumZahlen=${raumZahlen} gedimmt=${gedimmt} aktiverRaum=${aktuellerRaum} wandZahlen=${wandZahlen} kopf=${kopf} bestand=${bestand}
      onRoom=${(r) => { if (r) { setRaum(r); setWand(null); } else zuRaum(); }} onWand=${setWand} onQuickPhoto=${() => capture.quick()} />
    ${(ohneFlaechen || raeume.length === 0) && html`<p class="hinweis">Noch keine Räume aufgezogen – unter ⚙︎ Einstellungen → Etagen & Grundrisse → Räume.</p>`}
    ${aktuellerRaum && wand && html`<${WandMitFotos} api=${api} titel=${wandTitel(aktuellerRaum, wand, etage)}
      fotos=${wandFotos.filter(passt)} alleFotos=${fotos} gewerke=${basis.data.gewerke} phasen=${basis.data.phasen} listen=${basis.data.listen}
      onPhoto=${(extra = {}) => capture.atWand(etage, aktuellerRaum, wand, { gewerke: auswahlGewerke(basis.data.gewerke), phasen: basis.data.phasen, fotos, wandStelle, ...extra })}
      onClose=${() => setWand(null)} onChanged=${() => daten.reload()} />`}
    ${capture.overlay}
  </div>`;
}

/** Kleines Menü unter der Filter-Pille: Gewerk und Phase. Tipp daneben oder Escape schließt. */
function FilterMenue({ filter, gewerke, phasen, onWahl, onClose }) {
  const box = useRef(null);
  useEffect(() => {
    const taste = (e) => { if (e.key === 'Escape') onClose(); };
    const daneben = (e) => { if (box.current && !box.current.parentNode.contains(e.target)) onClose(); };
    document.addEventListener('keydown', taste);
    document.addEventListener('pointerdown', daneben);
    return () => { document.removeEventListener('keydown', taste); document.removeEventListener('pointerdown', daneben); };
  }, [onClose]);
  const eintrag = (feld, id, text) => html`<button role="menuitemradio" aria-checked=${filter[feld] === id}
    onClick=${() => onWahl({ ...filter, [feld]: id })}>${text}${filter[feld] === id ? ' ✓' : ''}</button>`;
  return html`<div class="menue" role="menu" ref=${box}>
    <div class="h">Gewerk</div>${eintrag('gewerk_id', '', 'Alle Gewerke')}${gewerke.map((g) => eintrag('gewerk_id', g.id, g.name))}
    <div class="h">Phase</div>${eintrag('phase_id', '', 'Alle Phasen')}${phasen.map((p) => eintrag('phase_id', p.id, p.name))}
  </div>`;
}

function WandMitFotos({ api, titel, fotos, alleFotos, gewerke, phasen, listen, onPhoto, onClose, onChanged }) {
  const urls = useUrls(api, fotos.map((f) => f.key_vorschau));
  const [teilen, setTeilen] = useState(false);
  const [offen, setOffen] = useState(null);
  const thumb = (f) => urls[f.key_vorschau] ?? '';
  const extra = html`<div class="knopfgitter klein">
      ${fotos.length > 0 && html`<button onClick=${() => setTeilen(true)}>Teilen…</button>`}</div>
    <${Checkliste} listen=${listen} fotos=${alleFotos} onFoto=${(checkpunkt) => onPhoto({ checkpunkt })} />`;
  // Dialoge außerhalb des Blatts: es ist auf dem Tablet verschoben (transform) und würde sie sonst einsperren.
  return html`<${Blatt} titel=${titel} untertitel=${`${fotos.length} ${fotos.length === 1 ? 'Foto' : 'Fotos'}`} onClose=${onClose}>
      <${StellePanel} ohneKopf titel=${titel} fotos=${fotos} phasen=${phasen} thumb=${thumb}
        onPhoto=${() => onPhoto()} onOpenFoto=${setOffen} onClose=${onClose} extra=${extra} />
    <//>
    ${teilen && html`<${ShareDialog} fotos=${fotos} thumb=${thumb} onClose=${() => setTeilen(false)}
      onShare=${(auswahl) => shareFotos(auswahl, { getBlob: blobLoader(api) })} />`}
    ${offen && html`<${FotoAnsicht} foto=${offen} gewerke=${gewerke} phasen=${phasen} onClose=${() => setOffen(null)} onChanged=${onChanged} />`}`;
}
