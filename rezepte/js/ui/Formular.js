import { html } from '../vendor/htm.js';
import { useEffect, useRef, useState } from '../vendor/preact.js';
import { verkleinere } from '../lib/bild.js';
import { holeEntwurf, merkeEntwurf, verwirfEntwurf } from '../lib/entwurf.js';
import { schlagworte, schlagworteAusText } from '../lib/suche.js';
import { alsText, ausText, mitDrei, schritteAusText } from '../lib/zutaten.js';
import { Konflikt } from '../data/remote.js';
import { namensform } from '../lib/karten.js';
import { ersetze, zurueck, zurueckNach } from '../lib/weg.js';
import { Karte } from './Karte.js';
import { Kopf } from './Rahmen.js';
import { Foto, Symbol, melde, useStore } from './basis.js';

const ausRezept = (r) => ({ titel: r?.titel ?? '', untertitel: r?.untertitel ?? '', portionen: `${r?.portionen ?? 2}`, dauer: `${r?.dauer_min ?? ''}`,
  schwierigkeit: `${r?.schwierigkeit ?? ''}`, schlagworte: (r?.schlagworte ?? []).join(', '), link: r?.quell_link ?? '',
  zutaten: r ? alsText(r.zutaten, r.portionen, false) : '', vorrat: r ? alsText(r.zutaten, r.portionen, true) : '',
  schritte: (r?.schritte ?? []).map((s) => s.text).join('\n') });

/** Formular → Datensatz oder { fehler }. */
export function pruefe(f, alt) {
  const portionen = Number(f.portionen); const dauer = f.dauer === '' ? null : Number(f.dauer);
  if (!f.titel.trim()) return { fehler: 'Das Rezept braucht einen Namen.' };
  if (!Number.isInteger(portionen) || portionen < 1 || portionen > 20) return { fehler: 'Portionen: bitte eine Zahl von 1 bis 20.' };
  if (dauer != null && (!Number.isInteger(dauer) || dauer < 1 || dauer > 2880)) return { fehler: 'Dauer: bitte ganze Minuten eintragen.' };
  let link = f.link.trim();
  if (link && !/^https?:\/\//i.test(link)) link = `https://${link}`;
  if (link) { try { if (!new URL(link).host.includes('.')) throw new Error(); } catch { return { fehler: 'Der Link stimmt nicht. Beispiel: www.chefkoch.de/rezept' }; } }
  const altZ = alt?.zutaten ?? [];
  const lies = (text, vorrat) => ausText(text, portionen, vorrat, altZ.filter((z) => !!z.vorrat === vorrat), alt?.portionen);
  return { felder: { titel: f.titel.trim(), untertitel: f.untertitel.trim(), portionen, dauer_min: dauer, schwierigkeit: f.schwierigkeit ? Number(f.schwierigkeit) : null,
    schlagworte: schlagworteAusText(f.schlagworte), quell_link: link || null, zutaten: [...lies(f.zutaten, false), ...lies(f.vorrat, true)], schritte: schritteAusText(f.schritte) } };
}

export function Formular({ id }) {
  const store = useStore();
  // Stand beim Öffnen: spätere Änderungen der anderen Person fallen beim Speichern als Konflikt auf.
  const [start] = useState(() => {
    const r = id ? store.rezept(id) : null;
    const e = holeEntwurf(id);
    return { r: e?.r ?? r, f: e?.f ?? ausRezept(r), ausEntwurf: !!e, fehlt: !!id && !r };
  });
  const [f, setF] = useState(start.f);
  const [hinweis, setHinweis] = useState(start.ausEntwurf);
  const [foto, setFoto] = useState(null); // { gross, klein, url }
  const [fehler, setFehler] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const fehlerEl = useRef(null);
  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => () => { if (foto) URL.revokeObjectURL(foto.url); }, [foto]);
  useEffect(() => { if (fehler) fehlerEl.current?.scrollIntoView({ block: 'center' }); }, [fehler]);
  if (start.fehlt) return html`<main class="seite nichts"><p>Dieses Rezept gibt es nicht mehr.</p><a class="knopf still" href="#/">Zu den Rezepten</a></main>`;

  const pruefen = start.r?.status === 'pruefen';
  const doppelt = pruefen && store.aktive().find((x) => namensform(x.titel) === namensform(f.titel));
  const ziel = pruefen ? '#/pruefen' : id ? `#/rezept/${id}` : '#/';
  const setze = (name) => (e) => { const neu = { ...f, [name]: e.target.value }; setF(neu); merkeEntwurf(id, { f: neu, r: start.r }); };
  const abbrechen = () => { verwirfEntwurf(id); zurueck(ziel); };
  const waehle = async (e) => {
    const datei = e.target.files?.[0]; e.target.value = '';
    if (!datei) return;
    setFehler('');
    try { const b = await verkleinere(datei); setFoto({ ...b, url: URL.createObjectURL(b.gross) }); } catch (x) { setFehler(x.message); }
  };
  const speichern = async (e) => {
    e.preventDefault();
    if (laeuft) return;
    const p = pruefe(f, start.r);
    if (p.fehler) { setFehler(''); setTimeout(() => setFehler(p.fehler)); return; }
    setLaeuft(true); setFehler('');
    try {
      const r = await store.speichern(id, pruefen ? { ...p.felder, status: 'fertig', hinweise: [] } : p.felder, start.r?.geaendert_am, foto);
      verwirfEntwurf(id);
      melde(pruefen ? `${r.titel} ist in der Sammlung` : 'Gespeichert');
      const naechste = pruefen && store.zuPruefen()[0];
      if (naechste) ersetze(`#/rezept/${naechste.id}/bearbeiten`); else zurueckNach(pruefen ? '#/' : `#/rezept/${r.id}`);
    } catch (x) {
      setLaeuft(false);
      if (x instanceof Konflikt) store.laden();
      setFehler(x instanceof Konflikt ? 'Das Rezept wurde inzwischen auf einem anderen Gerät geändert. Kopiere deine Änderungen, tippe auf „Abbrechen“ und öffne es neu.'
        : 'Speichern hat nicht geklappt. Dein Text bleibt hier erhalten. Prüfe die Internetverbindung und versuche es noch einmal.');
    }
  };
  const loeschen = async () => {
    setLaeuft(true);
    try {
      await store.papierkorb(id, true);
      verwirfEntwurf(id);
      zurueckNach(pruefen ? '#/pruefen' : '#/');
      melde('Rezept gelöscht', { text: 'Rückgängig', tun: () => store.papierkorb(id, false).catch(() => melde('Wiederherstellen hat nicht geklappt. Unter „Mehr“ kannst du es erneut versuchen.')) });
    } catch { setLaeuft(false); setFehler('Löschen hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.'); }
  };
  const vorhanden = schlagworte(store.aktive()).filter((s) => !schlagworteAusText(f.schlagworte).includes(s)).slice(0, 8);
  const bild = foto || start.r?.bild;

  const titel = pruefen ? (start.r.quelle === 'link' ? 'Rezept prüfen' : 'Karte prüfen') : id ? 'Rezept bearbeiten' : 'Neues Rezept';
  return html`<main class="seite tief formular"><form onSubmit=${speichern} noValidate>
    <${Kopf} titel=${titel} links=${html`<button type="button" class="rund glas" aria-label=${pruefen ? 'Zurück' : 'Abbrechen'} onClick=${abbrechen}><${Symbol} name=${pruefen ? 'zurueck' : 'zu'} /></button>`}>
      <button type="submit" class="knopf" disabled=${laeuft}>${laeuft ? 'Speichert …' : pruefen ? 'Passt so' : 'Speichern'}</button><//>
    <h1>${titel}</h1>
    ${doppelt && html`<p class="fehler">„${doppelt.titel}“ gibt es schon. <a href=${`#/rezept/${doppelt.id}`}>Ansehen</a></p>`}
    ${pruefen && start.r.hinweise?.length > 0 && html`<div class="pruefhinweise"><h2>Bitte ansehen</h2><ul>${start.r.hinweise.map((h, i) => html`<li key=${i}>${h}</li>`)}</ul></div>`}
    ${pruefen && (start.r.karte_vorn || start.r.karte_hinten) && html`<${Karte} rezept=${start.r} />`}
    ${pruefen && start.r.quelle === 'link' && start.r.quell_link && html`<p class="hinweis"><a href=${start.r.quell_link} target="_blank" rel="noopener noreferrer">Original ansehen</a></p>`}
    ${hinweis && html`<p class="hinweis">Dein angefangener Text ist wieder da. <button type="button" class="text-knopf"
      onClick=${() => { verwirfEntwurf(id); setHinweis(false); setF(ausRezept(start.r)); }}>Verwerfen</button></p>`}
    ${fehler && html`<p class="fehler" role="alert" ref=${fehlerEl}>${fehler}</p>`}
    <label class=${`foto-wahl ${bild ? 'mit' : ''}`}>
      ${foto ? html`<div class="foto"><img src=${foto.url} alt="" /></div>` : bild ? html`<${Foto} rezept=${start.r} pfad=${start.r.bild} />` : ''}
      <span><${Symbol} name="kamera" />${bild ? 'Foto ändern' : 'Foto hinzufügen'}</span>
      <input type="file" accept="image/*" onChange=${waehle} /></label>
    <div class="feld-gruppe"><label>Name<input value=${f.titel} maxlength="200" onInput=${setze('titel')} /></label>
    <label>Kurz beschrieben<input value=${f.untertitel} maxlength="200" onInput=${setze('untertitel')} /></label>
    <div class="drei">
      <label>Portionen<input type="number" inputmode="numeric" min="1" max="20" value=${f.portionen} onInput=${setze('portionen')} /></label>
      <label>Minuten<input type="number" inputmode="numeric" min="1" value=${f.dauer} onInput=${setze('dauer')} /></label>
      <label>Aufwand<select value=${f.schwierigkeit} onChange=${setze('schwierigkeit')}><option value="">offen</option><option value="1">einfach</option><option value="2">mittel</option><option value="3">hoch</option></select></label>
    </div></div>
    <div class="feld-gruppe"><label>Zutaten <small>${start.r && mitDrei(start.r.zutaten, Number(f.portionen)) ? 'Drei Werte gelten für 2, 3 und 4 Portionen' : `Eine je Zeile, für ${f.portionen || '…'} ${f.portionen === '1' ? 'Portion' : 'Portionen'}`}</small>
      <textarea rows="7" placeholder=${'250 g Spaghetti\n2 Zwiebeln\n½ Bund Basilikum'} value=${f.zutaten} onInput=${setze('zutaten')}></textarea></label>
    <label>Aus dem Vorrat <small>Was ihr meist zu Hause habt</small>
      <textarea rows="3" placeholder=${'2 EL Olivenöl\nSalz'} value=${f.vorrat} onInput=${setze('vorrat')}></textarea></label></div>
    <div class="feld-gruppe"><label>Zubereitung <small>Ein Schritt je Zeile</small>
      <textarea rows="9" value=${f.schritte} onInput=${setze('schritte')}></textarea></label></div>
    <div class="feld-gruppe"><label>Schlagworte <small>Mit Komma getrennt</small><input value=${f.schlagworte} placeholder="Pasta, vegetarisch" autocapitalize="off" onInput=${setze('schlagworte')} /></label>
    ${vorhanden.length > 0 && html`<div class="filterzeile">${vorhanden.map((s) => html`<button type="button" class="filter" key=${s}
      onClick=${() => setze('schlagworte')({ target: { value: [...schlagworteAusText(f.schlagworte), s].join(', ') } })}>${s}</button>`)}</div>`}
    <label>Link zum Original<input type="url" inputmode="url" autocapitalize="off" value=${f.link} onInput=${setze('link')} /></label></div>
    ${id && html`<button type="button" class="knopf still rot breit" disabled=${laeuft} onClick=${loeschen}>Rezept löschen</button>`}
  </form></main>`;
}
