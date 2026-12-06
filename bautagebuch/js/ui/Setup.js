// Einstellungen (#/einrichtung): gruppierte Liste; Unterseiten über #/einrichtung?seite=… mit den Formularen.
import { html } from '../vendor/htm.js';
import { useState, useRef } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad, useUrls, sortiert } from './hooks.js';
import { safeName } from '../lib/keys.js';
import { checklisten } from './Checkliste.js';
import { RaumEditor } from './RaumEditor.js';
import { deleteRaum } from '../data/actions.js';
import { monatsArchiv } from '../data/archiv.js';
import { blobLoader } from './Share.js';
import { Bestaetigung } from './Bestaetigung.js';
import { Seitenkopf, KopfRechts } from './Seitenkopf.js';
import { Symbol } from './symbole.js';

const kurzId = () => crypto.randomUUID().slice(0, 8);
async function bildMasse(api, file) {
  if (api.imageSize) return api.imageSize(file);
  const b = await createImageBitmap(file); const m = { width: b.width, height: b.height }; b.close?.(); return m;
}

// Gruppen und Zeilen der Einstellungsliste (Spec §6). unter(d) = graue Unterzeile aus den geladenen Daten.
const anzahl = (n, eins, viele) => `${n} ${n === 1 ? eins : viele}`;
export const EINSTELLUNG_SEITEN = [
  { gruppe: 'Haus', zeilen: [
    { seite: 'etagen', titel: 'Etagen & Grundrisse', symbol: 'grundriss', unter: (d) => `${anzahl(d.etagen.length, 'Etage', 'Etagen')} · ${anzahl(d.raeume.length, 'Raum', 'Räume')} · Nordrichtung` },
    { seite: 'standort', titel: 'Standort', symbol: 'standort', unter: (d) => (koordinaten(d) ? 'Für das Wetter · gesetzt' : 'Für das Wetter · noch nicht gesetzt') },
  ] },
  { gruppe: 'Bauprojekt', zeilen: [
    { seite: 'gewerke', titel: 'Gewerke', symbol: 'werkzeug', unter: (d) => anzahl(d.gewerke.length, 'Gewerk', 'Gewerke') },
    { seite: 'phasen', titel: 'Phasen', symbol: 'phasen', unter: (d) => anzahl(d.phasen.length, 'Phase', 'Phasen') },
    { seite: 'firmen', titel: 'Firmen & Personen', symbol: 'personen', unter: (d) => `${anzahl(d.firmen.length, 'Firma', 'Firmen')} · ${anzahl(d.personen.length, 'Person', 'Personen')}` },
  ] },
  { gruppe: 'Fotos & Ablage', zeilen: [
    { seite: 'checklisten', titel: 'Foto-Checklisten', symbol: 'checkliste', unter: (d) => anzahl(checklisten(d.einstellungen).length, 'Liste', 'Listen') },
    { seite: 'dokumente', titel: 'Dokumente', symbol: 'dokument', unter: (d) => anzahl(d.dokumente.length, 'Dokument', 'Dokumente') },
    { seite: 'archiv', titel: 'Archiv', symbol: 'archiv', unter: () => 'Einen Monat als ZIP herunterladen' },
    { seite: 'papierkorb', titel: 'Papierkorb', symbol: 'papierkorb', unter: () => '90 Tage wiederherstellbar', href: '#/papierkorb' },
  ] },
];
const TITEL = Object.fromEntries(EINSTELLUNG_SEITEN.flatMap((g) => g.zeilen.map((z) => [z.seite, z.titel])));
const koordinaten = (d) => d.einstellungen.find((e) => e.schluessel === 'haus_koordinaten')?.wert;
const seiteAusHash = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('seite');

/** Kopf der Unterseiten: „‹ Einstellungen“ zurück, darunter der Titel. */
export function UnterseitenKopf({ titel }) {
  return html`<div class="seitenkopf"><a class="pille zurueck" href="#/einrichtung">‹ Einstellungen</a>
      <span class="flex1"></span><${KopfRechts} bereich="einstellungen" zahnrad=${false} /></div>
    <h1 class="e-seitentitel">${titel}</h1>`;
}

export function Setup({ extra = null }) {
  const api = useApi();
  const d = useLoad(async (quelle) => {
    const [etagen, raeume, gewerke, phasen, personen, firmen, dokumente, einstellungen] = await Promise.all(
      ['etagen', 'raeume', 'gewerke', 'phasen', 'personen', 'firmen', 'dokumente', 'einstellungen'].map((t) => quelle.list(t)));
    return { etagen: sortiert(etagen), raeume, gewerke: sortiert(gewerke), phasen: sortiert(phasen), personen: sortiert(personen), firmen: sortiert(firmen), dokumente, einstellungen };
  });
  if (!d.data) return html`<p class="hinweis">Lädt …</p>`;
  const r = d.reload;
  const seite = seiteAusHash();
  if (!Object.hasOwn(TITEL, seite ?? '') || seite === 'papierkorb') return html`<div class="setup e-liste">
    <${Seitenkopf} titel="Einstellungen" zahnrad=${false} bereich="einstellungen" />
    ${extra}
    ${EINSTELLUNG_SEITEN.map((g) => html`<section class="e-gruppe"><h2>${g.gruppe}</h2>
      <div class="karte k-zeilen">${g.zeilen.map((z) => html`<a class="listenzeile" href=${z.href ?? `#/einrichtung?seite=${z.seite}`}>
        <span class="e-symbol"><${Symbol} name=${z.symbol} /></span>
        <span class="flex1"><b>${z.titel}</b><small class="hinweis">${z.unter(d.data)}</small></span>
        <span aria-hidden="true">›</span></a>`)}</div></section>`)}
  </div>`;
  return html`<div class="setup e-seite">
    <${UnterseitenKopf} titel=${TITEL[seite]} />
    ${seite === 'etagen' && html`
      ${d.data.etagen.map((e) => html`<${EtageKarte} key=${e.id} api=${api} etage=${e} raeume=${d.data.raeume.filter((x) => x.etage_id === e.id)} reload=${r} />`)}
      <${NeueZeile} felder=${[['name', 'Neue Etage (z. B. KG, EG, DG)']]} knopf="Etage anlegen"
        onSave=${async (v) => { await api.insert('etagen', { name: v.name, sortierung: d.data.etagen.length + 1, nord_grad: 0 }); r(); }} />`}
    ${seite === 'standort' && html`<${Koordinaten} api=${api} wert=${koordinaten(d.data)} reload=${r} />`}
    ${seite === 'gewerke' && html`<${Gewerke} api=${api} gewerke=${d.data.gewerke} reload=${r} />`}
    ${seite === 'phasen' && html`
      <${Liste} api=${api} tabelle="phasen" rows=${d.data.phasen} text=${(p) => p.name} reload=${r} />
      <${NeueZeile} felder=${[['name', 'Neue Phase']]} knopf="Phase anlegen"
        onSave=${async (v) => { await api.insert('phasen', { name: v.name, sortierung: d.data.phasen.length + 1 }); r(); }} />`}
    ${seite === 'firmen' && html`
      <h3>Firmen</h3>
      <${Liste} api=${api} tabelle="firmen" rows=${d.data.firmen} text=${(f) => `${f.name}${f.kontakt ? ` · ${f.kontakt}` : ''}`} reload=${r} />
      <${NeueZeile} felder=${[['name', 'Firma'], ['kontakt', 'Kontakt (optional)']]} knopf="Firma anlegen"
        onSave=${async (v) => { await api.insert('firmen', { name: v.name, kontakt: v.kontakt || null }); r(); }} />
      <h3>Personen</h3>
      <p class="hinweis">Mit E-Mail-Adresse wird die Person beim Anmelden als Verfasser erkannt.</p>
      <${Liste} api=${api} tabelle="personen" rows=${d.data.personen} text=${(p) => `${p.name}${p.email ? ` · ${p.email}` : ''}`} reload=${r} />
      <${NeueZeile} felder=${[['name', 'Name'], ['email', 'E-Mail (optional)']]} knopf="Person anlegen"
        onSave=${async (v) => { await api.insert('personen', { name: v.name, email: v.email || null, ist_nutzer: !!v.email }); r(); }} />`}
    ${seite === 'checklisten' && html`<${Checklisten} api=${api} listen=${checklisten(d.data.einstellungen)} reload=${r} />`}
    ${seite === 'dokumente' && html`<${Dokumente} api=${api} dokumente=${d.data.dokumente} reload=${r} />`}
    ${seite === 'archiv' && html`<${Archiv} api=${api} />`}
  </div>`;
}

function EtageKarte({ api, etage, raeume, reload }) {
  const [raumFrage, setRaumFrage] = useState(null);
  const [modus, setModus] = useState(null); // 'raeume' | 'passpunkte'
  const [editor, setEditor] = useState(null); // { raum: null | raum }
  const [pp, setPpState] = useState([]);
  const ppRef = useRef([]); // schnelle Tipps hintereinander dürfen keinen Punkt verlieren
  const setPp = (v) => { ppRef.current = v; setPpState(v); };
  const urls = useUrls(api, [etage.plan_key, etage.bestand_key]);

  const [fehler, setFehler] = useState('');
  const hochladen = (feld) => async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setFehler('');
    try { await hochladenIntern(feld, file); } catch (err) { setFehler(`Hochladen fehlgeschlagen: ${err.message ?? err}`); }
  };
  const hochladenIntern = async (feld, file) => {
    const key = `plaene/${etage.id}-${feld === 'bestand' ? 'bestand-' : ''}${Date.now().toString(36)}-${safeName(file.name)}`;
    await api.put(key, file, file.type || 'image/png');
    if (feld === 'plan') { const m = await bildMasse(api, file); await api.update('etagen', etage.id, { plan_key: key, plan_breite: m.width, plan_hoehe: m.height }); }
    else await api.update('etagen', etage.id, { bestand_key: key, bestand_passpunkte: null });
    reload();
  };
  const tipp = async (e) => {
    if (modus !== 'passpunkte') return;
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: Math.round(((e.clientX - r.left) / r.width) * 10000) / 100, y: Math.round(((e.clientY - r.top) / r.height) * 10000) / 100 };
    const neu = [...ppRef.current, p]; setPp(neu);
    if (neu.length === 4) {
      await api.update('etagen', etage.id, { bestand_passpunkte: { plan: neu.slice(0, 2), bestand: neu.slice(2) } });
      setPp([]); setModus(null); reload();
    }
  };
  const ppHinweis = ['Punkt 1 im neuen Plan antippen (z. B. eine Hausecke)', 'Punkt 2 im neuen Plan (möglichst weit entfernt)',
    'Denselben Punkt 1 im Bestandsplan', 'Denselben Punkt 2 im Bestandsplan'][pp.length];
  const zeigeBestand = modus === 'passpunkte' && pp.length >= 2;
  const raumText = (r) => (!(r.ecken?.length >= 3) ? `${r.name} – neu zeichnen` : r.pruefen ? `${r.name} – bitte prüfen` : r.name);

  return html`<div class="karte etage">
    <b>${etage.name}</b>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <label>Grundriss (Bild)<input type="file" accept="image/*" name=${`plan-${etage.id}`} onChange=${hochladen('plan')} /></label>
    <label>Nordrichtung: ${etage.nord_grad ?? 0}° <span class="nordpfeil" style=${`transform: rotate(${etage.nord_grad ?? 0}deg)`}>⬆︎N</span>
      <input type="range" min="0" max="359" name=${`nord-${etage.id}`} value=${etage.nord_grad ?? 0}
        onChange=${async (e) => { await api.update('etagen', etage.id, { nord_grad: Number(e.target.value) }); reload(); }} /></label>
    <label>Bestandsplan (optional)<input type="file" accept="image/*" name=${`bestand-${etage.id}`} onChange=${hochladen('bestand')} /></label>
    <div class="knopfgitter klein">
      <button aria-pressed=${modus === 'raeume'} onClick=${() => { setEditor(null); setModus(modus === 'raeume' ? null : 'raeume'); }}>Räume (${raeume.length})</button>
      ${etage.bestand_key && html`<button aria-pressed=${modus === 'passpunkte'} onClick=${() => { setPp([]); setModus(modus === 'passpunkte' ? null : 'passpunkte'); }}>Passpunkte${etage.bestand_passpunkte ? ' ✓' : ''}</button>`}
    </div>
    ${modus === 'raeume' && (editor
      ? html`<${RaumEditor} key=${editor.raum?.id ?? 'neu'} api=${api} etage=${etage} raum=${editor.raum} planUrl=${urls[etage.plan_key]}
          andere=${raeume.filter((r) => r.id !== editor.raum?.id)} onDone=${(gespeichert) => { setEditor(null); if (gespeichert) reload(); }} />`
      : html`<div>
          <button class="primaer" onClick=${() => setEditor({ raum: null })}>+ Neuer Raum</button>
          <ul class="liste">${raeume.map((r) => html`<li><span>${raumText(r)}</span>
            <span><button data-bearbeiten=${r.id} onClick=${() => setEditor({ raum: r })}>${r.ecken?.length >= 3 ? 'Bearbeiten' : 'Zeichnen'}</button>
            <button aria-label="Löschen" onClick=${() => setRaumFrage(r)}>🗑</button></span></li>`)}</ul>
          ${raumFrage && html`<${Bestaetigung} titel=${`Raum „${raumFrage.name}“ löschen?`} text="Seine Fotos kommen in den Eingang."
            onAbbrechen=${() => setRaumFrage(null)} onJa=${async () => { const r = raumFrage; setRaumFrage(null); await deleteRaum(api, r); reload(); }} />`}
        </div>`)}
    ${modus === 'passpunkte' && html`<div>
      <p class="hinweis">${ppHinweis}</p>
      <div class="setup-plan" style=${`aspect-ratio: ${etage.plan_breite && etage.plan_hoehe ? etage.plan_breite / etage.plan_hoehe : 1.4}`} onClick=${tipp}>
        <img src=${(zeigeBestand ? urls[etage.bestand_key] : urls[etage.plan_key]) ?? ''} alt="" draggable="false" />
        ${pp.filter((_, i) => (zeigeBestand ? i >= 2 : i < 2)).map((p) => html`<span class="pp" style=${`left:${p.x}%;top:${p.y}%`}>+</span>`)}
      </div>
    </div>`}
  </div>`;
}

function Gewerke({ api, gewerke, reload }) {
  const [v, setV] = useState({ bereich: '', name: '', din: '', eigen: false });
  const [fehler, setFehler] = useState('');
  return html`<div>
    <${Liste} api=${api} tabelle="gewerke" rows=${gewerke} text=${(g) => `${g.bereich} · ${g.name}${g.din276 ? ` (${g.din276})` : ''}${g.eigenleistung ? ' · Eigenleistung' : ''}`} reload=${reload} />
    <div class="karte formular">
      <input name="gewerk-bereich" placeholder="Bereich (z. B. Technik)" value=${v.bereich} onInput=${(e) => setV({ ...v, bereich: e.target.value })} />
      <input name="gewerk-name" placeholder="Gewerk (z. B. Elektro)" value=${v.name} onInput=${(e) => setV({ ...v, name: e.target.value })} />
      <input name="gewerk-din" placeholder="DIN 276 (optional)" value=${v.din} onInput=${(e) => setV({ ...v, din: e.target.value })} />
      <label class="check"><input type="checkbox" checked=${v.eigen} onChange=${(e) => setV({ ...v, eigen: e.target.checked })} /> Eigenleistung</label>
      <button class="primaer" onClick=${async () => {
        if (!v.bereich.trim() || !v.name.trim()) { setFehler('Bitte Bereich und Name angeben.'); return; }
        await api.insert('gewerke', { bereich: v.bereich.trim(), name: v.name.trim(), din276: v.din.trim() || null, eigenleistung: v.eigen, sortierung: gewerke.length + 1 });
        setV({ bereich: v.bereich, name: '', din: '', eigen: false }); setFehler(''); reload();
      }}>Gewerk anlegen</button>
      ${fehler && html`<p class="fehler">${fehler}</p>`}
    </div></div>`;
}

function Dokumente({ api, dokumente, reload }) {
  const urls = useUrls(api, dokumente.map((x) => x.key));
  const [frage, setFrage] = useState(null);
  const [fehler, setFehler] = useState('');
  return html`<div>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <p class="hinweis">Fachpläne (Elektro, Sanitär, Statik), DXF-Dateien usw.</p>
    ${dokumente.map((x) => html`<div class="zeile"><a href=${urls[x.key]} target="_blank" rel="noopener">${x.titel}</a>
      <button aria-label="Löschen" onClick=${() => setFrage(x)}>🗑</button></div>`)}
    ${frage && html`<${PapierkorbFrage} api=${api} tabelle="dokumente" row=${frage} onDone=${reload} onAbbrechen=${() => setFrage(null)} onFehler=${setFehler} />`}
    <label>Dokument hinzufügen<input type="file" name="dokument" onChange=${async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      const key = `dokumente/${kurzId()}-${safeName(f.name)}`;
      await api.put(key, f, f.type || 'application/octet-stream');
      await api.insert('dokumente', { titel: f.name, key, mime: f.type || null, groesse: f.size });
      reload();
    }} /></label></div>`;
}

function Koordinaten({ api, wert, reload }) {
  const [v, setV] = useState({ lat: wert?.lat ?? '', lon: wert?.lon ?? '' });
  const [fehler, setFehler] = useState('');
  return html`<div><p class="hinweis">Breite und Länge des Hauses; daraus kommt das Wetter im Tagebuch.</p>
    <div class="zeile"><input name="lat" inputmode="decimal" placeholder="Breite, z. B. 51.6" value=${v.lat} onInput=${(e) => setV({ ...v, lat: e.target.value })} />
      <input name="lon" inputmode="decimal" placeholder="Länge, z. B. 6.2" value=${v.lon} onInput=${(e) => setV({ ...v, lon: e.target.value })} /></div>
    <button onClick=${async () => {
      const lat = Number(`${v.lat}`.replace(',', '.')); const lon = Number(`${v.lon}`.replace(',', '.'));
      if (`${v.lat}`.trim() === '' || `${v.lon}`.trim() === '' || !Number.isFinite(lat) || !Number.isFinite(lon)) { setFehler('Bitte Breite und Länge eintragen.'); return; }
      setFehler('');
      await api.upsert('einstellungen', { schluessel: 'haus_koordinaten', wert: { lat, lon } }, 'schluessel'); reload();
    }}>Koordinaten speichern</button>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}</div>`;
}

function Checklisten({ api, listen, reload }) {
  const [name, setName] = useState('');
  const [punkte, setPunkte] = useState('');
  const [frage, setFrage] = useState(null); // Index der Liste
  const speichern = (wert) => api.upsert('einstellungen', { schluessel: 'checklisten', wert }, 'schluessel');
  return html`<div>
    <p class="hinweis">Kontrollpunkte, zu denen ein Foto gemacht werden soll (z. B. für den Statiker).</p>
    ${frage !== null && html`<${Bestaetigung} titel=${`Checkliste „${listen[frage]?.name}“ löschen?`} text="Die Fotos bleiben erhalten."
      onAbbrechen=${() => setFrage(null)} onJa=${async () => { const i = frage; setFrage(null); await speichern(listen.filter((_, j) => j !== i)); reload(); }} />`}
    ${listen.map((l, i) => html`<div class="karte"><div class="zeile"><b>${l.name}</b>
      <button aria-label="Löschen" onClick=${() => setFrage(i)}>🗑</button></div>
      <div class="hinweis">${l.punkte.join(' · ')}</div></div>`)}
    <input name="checkliste-name" placeholder="Name (z. B. Dach)" value=${name} onInput=${(e) => setName(e.target.value)} />
    <textarea name="checkliste-punkte" placeholder="Ein Punkt pro Zeile" value=${punkte} onInput=${(e) => setPunkte(e.target.value)} />
    <button onClick=${async () => {
      const p = punkte.split('\n').map((x) => x.trim()).filter(Boolean);
      if (!name.trim() || !p.length) return;
      await speichern([...listen, { name: name.trim(), punkte: p }]); setName(''); setPunkte(''); reload();
    }}>Checkliste anlegen</button></div>`;
}

function Archiv({ api }) {
  const [monat, setMonat] = useState(new Date().toISOString().slice(0, 7));
  const [status, setStatus] = useState('');
  const speichern = api.downloadZip ?? ((daten, name) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([daten], { type: 'application/zip' })); a.download = name; a.click();
  });
  return html`<div>
    <p class="hinweis">Das vollständige Archiv erzeugt der wöchentliche Export. Hier: ein Monat als ZIP (Daten + Fotos).</p>
    <div class="zeile"><input type="month" name="archiv-monat" value=${monat} onInput=${(e) => setMonat(e.target.value)} />
      <button onClick=${async () => {
        setStatus('Wird erstellt …');
        try { const z = await monatsArchiv(api, monat, blobLoader(api)); speichern(z.daten, z.name); setStatus(''); }
        catch { setStatus('Archiv konnte nicht erstellt werden (Netz?).'); }
      }}>Archiv herunterladen</button></div>
    ${status && html`<p class="hinweis">${status}</p>`}</div>`;
}

/** Liste mit 🗑 je Zeile; Löschen fragt erst und legt dann in den Papierkorb. */
function Liste({ api, tabelle, rows, text, reload }) {
  const [frage, setFrage] = useState(null);
  const [fehler, setFehler] = useState('');
  return html`<ul class="liste">${rows.map((x) => html`<li><span>${text(x)}</span>
    <button aria-label="Löschen" onClick=${() => setFrage(x)}>🗑</button></li>`)}</ul>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    ${frage && html`<${PapierkorbFrage} api=${api} tabelle=${tabelle} row=${frage} onDone=${reload} onAbbrechen=${() => setFrage(null)} onFehler=${setFehler} />`}`;
}

/** Rückfrage vor dem Löschen; geht sofort zu (kein Doppeltipp), Fehler meldet onFehler. */
function PapierkorbFrage({ api, tabelle, row, onDone, onAbbrechen, onFehler }) {
  const laeuft = useRef(false);
  return html`<${Bestaetigung} titel="In den Papierkorb?" text=${`„${row.name ?? row.titel}“ – 90 Tage wiederherstellbar.`}
    onAbbrechen=${onAbbrechen} onJa=${async () => {
      if (laeuft.current) return;
      laeuft.current = true; onAbbrechen();
      try { await api.softDelete(tabelle, row.id); onDone(); } catch (err) { onFehler(`Löschen hat nicht geklappt: ${err.message ?? err}`); }
    }} />`;
}

function NeueZeile({ felder, knopf, onSave }) {
  const leer = Object.fromEntries(felder.map(([k]) => [k, '']));
  const [v, setV] = useState(leer);
  return html`<div class="zeile neu">
    ${felder.map(([k, ph]) => html`<input name=${`neu-${k}`} placeholder=${ph} value=${v[k]} onInput=${(e) => setV({ ...v, [k]: e.target.value })} />`)}
    <button onClick=${async () => { if (!v[felder[0][0]].trim()) return; await onSave(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x.trim()]))); setV(leer); }}>${knopf}</button>
  </div>`;
}
