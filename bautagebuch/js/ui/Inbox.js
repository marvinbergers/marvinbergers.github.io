// Eingang: unsortierte Fotos markieren und gemeinsam einer Stelle, einem Gewerk und einer Phase zuordnen.
import { html } from '../vendor/htm.js';
import { KopfRechts } from './Seitenkopf.js';
import { Symbol } from './symbole.js';
import { useState, useEffect } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad, useUrls, sortiert } from './hooks.js';
import { importFiles, assignFotos, imEingang } from '../data/inbox.js';
import { pickFile } from './capture.js';
import { FloorPlan } from './FloorPlan.js';
import { CategoryPicker } from './CategoryPicker.js';
import { pickEtage } from '../lib/filter.js';
import { ensureWand, wandTitel } from '../data/actions.js';
import { sortByFrequency, countUsage } from '../lib/frequency.js';
import { Bestaetigung } from './Bestaetigung.js';
import { auswahlGewerke } from '../lib/zeitplan.js';
import { EingangVollbild } from './EingangVollbild.js';

export function Inbox() {
  const api = useApi();
  const [markiert, setMarkiert] = useState(new Set());
  const [schritt, setSchritt] = useState(null); // null | 'stelle' | {stelle}
  const [meldung, setMeldung] = useState('');
  const [etageId, setEtageId] = useState(null);
  const [auswahl, setAuswahl] = useState(false); // Auswahlmodus: Tipp setzt Haken statt das Foto zu öffnen
  const [offen, setOffen] = useState(null); // Foto im Vollbild (Task 2)
  const [loeschFrage, setLoeschFrage] = useState(false);

  const d = useLoad(async (quelle) => {
    const [fotos, etagen, gewerke, phasen, wartend] = await Promise.all([
      quelle.list('fotos'), quelle.list('etagen'), quelle.list('kosten_gewerke'), quelle.list('phasen'), quelle.queue.count(),
    ]);
    return { alle: fotos, fotos: fotos.filter(imEingang).sort((a, b) => `${b.aufgenommen_am}`.localeCompare(`${a.aufgenommen_am}`)),
      etagen: sortiert(etagen), gewerke: sortByFrequency(auswahlGewerke(gewerke), countUsage(fotos)), phasen: sortiert(phasen), wartend };
  });

  const melde = (r) => setMeldung([r.neu && `${r.neu} neu`, r.doppelt && `${r.doppelt} schon vorhanden`, r.fehler && `${r.fehler} nicht lesbar`,
    r.nichtGespeichert && `${r.nichtGespeichert} nicht gespeichert`].filter(Boolean).join(', ') + (r.meldungen.length ? ` – ${r.meldungen.join('; ')}` : ''));
  const importieren = async (files) => {
    if (!files.length) return;
    try { melde(await importFiles(api, files)); } catch (e) { setMeldung(`Fehler beim Import: ${e.message}`); }
    d.reload();
  };

  // Über „Teilen“ (Android) angekommene Fotos übernehmen – erst nach dem sicheren Einreihen löschen.
  useEffect(() => {
    (async () => {
      const geteilt = (await api.queue.peekShared?.()) ?? [];
      if (!geteilt.length) return;
      const summe = { neu: 0, doppelt: 0, fehler: 0, nichtGespeichert: 0, meldungen: [] };
      for (const { key, file } of geteilt) {
        const r = await importFiles(api, [file]).catch((e) => ({ neu: 0, doppelt: 0, fehler: 0, nichtGespeichert: 1, meldungen: [`${file.name}: ${e.message}`] }));
        for (const k of ['neu', 'doppelt', 'fehler', 'nichtGespeichert']) summe[k] += r[k];
        summe.meldungen.push(...r.meldungen);
        if (!r.nichtGespeichert) await api.queue.removeShared(key);
      }
      melde(summe); d.reload();
    })();
  }, []);

  const fotos = d.data?.fotos ?? [];
  const urls = useUrls(api, fotos.map((f) => f.key_vorschau));
  const toggle = (id) => { const n = new Set(markiert); n.has(id) ? n.delete(id) : n.add(id); setMarkiert(n); };

  // Einsortieren aus dem Vollbild markiert nur dieses eine Foto; beim Abbrechen darf es nicht markiert bleiben.
  const abbrechen = () => { setSchritt(null); if (!auswahl) setMarkiert(new Set()); };

  if (schritt === 'stelle') {
    const etage = pickEtage(d.data.etagen, etageId);
    return html`<${WandWaehlen} api=${api} etage=${etage} etagen=${d.data.etagen} onEtage=${setEtageId}
      onWahl=${(stelle) => setSchritt({ stelle })} onAbbruch=${abbrechen} />`;
  }
  if (schritt?.stelle) {
    return html`<div class="karte"><${CategoryPicker} titel=${`${markiert.size} Fotos → ${schritt.stelle.name}`}
      gewerke=${d.data.gewerke} phasen=${d.data.phasen}
      onComplete=${async ({ gewerk_id, phase_id }) => {
        // Nur Gewähltes überschreiben; nicht Gewähltes bleibt, wie es ist.
        await assignFotos(api, [...markiert], { stelle_id: schritt.stelle.id, ...(gewerk_id && { gewerk_id }), ...(phase_id && { phase_id }) });
        setMarkiert(new Set()); setSchritt(null); d.reload();
      }} />
      <button onClick=${abbrechen}>Abbrechen</button></div>`;
  }

  const n = markiert.size;
  const tipp = (id) => (auswahl ? toggle(id) : setOffen(id));
  const auswahlUmschalten = () => { if (auswahl) setMarkiert(new Set()); setAuswahl(!auswahl); };
  const loeschen = async () => {
    setLoeschFrage(false);
    const rest = new Set(markiert);
    try {
      for (const id of markiert) { await api.softDelete('fotos', id); rest.delete(id); }
      setMeldung('');
    } catch {
      setMeldung(`Keine Verbindung – ${rest.size} ${rest.size === 1 ? 'Foto wurde' : 'Fotos wurden'} nicht gelöscht. Bitte später nochmal versuchen.`);
    } finally {
      setMarkiert(rest); d.reload();
    }
  };

  return html`<div>
    <div class="seitenkopf eingang-kopf"><h1>Eingang${fotos.length ? html` <span class="anzahl">${fotos.length}</span>` : ''}</h1><span class="flex1"></span>
      <button class="pille importieren" aria-label="Importieren" title="Aus der Galerie importieren" onClick=${async () => importieren(await pickFile({ kamera: false, mehrere: true }))}><${Symbol} name="importieren" /></button>
      ${fotos.length > 0 && html`<button class="pille auswaehlen" aria-pressed=${auswahl} onClick=${auswahlUmschalten}>${auswahl ? 'Fertig' : 'Auswählen'}</button>`}
      <${KopfRechts} bereich="eingang" zahnrad=${false} /></div>
    ${meldung && html`<p class=${meldung.startsWith('Keine Verbindung') ? 'fehler' : 'hinweis'} role=${meldung.startsWith('Keine Verbindung') ? 'alert' : 'status'}>${meldung}</p>`}
    ${d.data?.wartend > 0 && html`<p class="hinweis">${d.data.wartend} Foto(s) warten noch auf den Upload.</p>`}
    ${!d.loading && fotos.length === 0 && html`<p class="leer">Alles einsortiert.</p>`}
    <div class=${`eingang-raster${auswahl ? ' waehlend' : ''}`}>
      ${fotos.map((f) => html`<button class="kachel" data-foto=${f.id} aria-pressed=${markiert.has(f.id) ? 'true' : 'false'} onClick=${() => tipp(f.id)}>
        <img src=${urls[f.key_vorschau] ?? ''} alt="" loading="lazy" />
        ${f.stelle_id && html`<span class="marke">Stelle ✓</span>`}${f.datum_geschaetzt && html`<span class="marke">Datum geschätzt</span>`}
      </button>`)}
    </div>
    ${auswahl && n > 0 && html`<div class="eingang-aktionen">
      <button class="primaer einsortieren" onClick=${() => setSchritt('stelle')}>Einsortieren (${n})</button>
      <button class="papierkorb" aria-label="In den Papierkorb" onClick=${() => setLoeschFrage(true)}><${Symbol} name="papierkorb" size=${20} /></button>
    </div>`}
    ${loeschFrage && html`<${Bestaetigung} titel=${`${n} ${n === 1 ? 'Foto' : 'Fotos'} in den Papierkorb?`} text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setLoeschFrage(false)} onJa=${loeschen} />`}
    ${offen && html`<${EingangVollbild} fotos=${fotos} startId=${offen} onClose=${() => setOffen(null)}
      onEinsortieren=${(foto) => { setOffen(null); setMarkiert(new Set([foto.id])); setSchritt('stelle'); }}
      onLoeschen=${async (foto) => { try { await api.softDelete('fotos', foto.id); } finally { d.reload(); } }} />`}
  </div>`;
}

function WandWaehlen({ api, etage, etagen, onEtage, onWahl, onAbbruch }) {
  const [raum, setRaum] = useState(null);
  const [meldung, setMeldung] = useState('');
  const r = useLoad(async (quelle) => (etage ? quelle.list('raeume', { etage_id: etage.id }) : []), [etage?.id]);
  const urls = useUrls(api, [etage?.plan_key]);
  if (!etage) return html`<p>Keine Etage angelegt.</p>`;
  const kopf = html`<select aria-label="Etage" value=${etage.id} onChange=${(e) => { setRaum(null); onEtage(e.target.value); }}>
    ${etagen.map((e) => html`<option value=${e.id}>${e.name}</option>`)}</select>`;
  return html`<div>
    <p><b>${raum ? 'Wand wählen' : 'Raum wählen'}</b></p>
    <${FloorPlan} etage=${etage} planUrl=${urls[etage.plan_key]} raeume=${r.data ?? []} aktiverRaum=${raum} kopf=${kopf} ohneSchnellfoto=${true}
      onRoom=${setRaum} onWand=${async (wand) => {
        setMeldung('');
        try {
          const st = await ensureWand(api, etage, raum, wand);
          onWahl({ ...st, name: wandTitel(raum, wand, etage) });
        } catch { setMeldung('Keine Verbindung – die Wand kann gerade nicht angelegt werden. Bitte später einsortieren.'); }
      }} />
    ${meldung && html`<p class="fehler" role="alert">${meldung}</p>`}
    <button onClick=${onAbbruch}>Abbrechen</button>
  </div>`;
}
