// Ein Tag im Bautagebuch: Einträge nach Art (mit Gewerk), Fotos nach Stelle, Anwesenheit mit Stunden.
// Neue Einträge und Änderungen laufen über das Pop-up (EintragBlatt); jeder Eintrag trägt den Namen des Verfassers.
import { html } from '../vendor/htm.js';
import { useState, useEffect, useRef } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad, useUrls, sortiert } from './hooks.js';
import { findTag, ensureTag, nameOf } from '../data/diary.js';
import { groupFotosByDay } from '../lib/days.js';
import { weatherText } from '../lib/weather.js';
import { ARTEN, artName } from '../lib/tagebuch.js';
import { UnterKopf } from './Seitenkopf.js';
import { Symbol } from './symbole.js';
import { ShareDialog, shareFotos, blobLoader } from './Share.js';
import { FotoAnsicht } from './FotoAnsicht.js';
import { EintragBlatt } from './EintragBlatt.js';
import { Bestaetigung } from './Bestaetigung.js';
import { wandTitel } from '../data/actions.js';

const REIHENFOLGE = Object.fromEntries(ARTEN.map(([t], i) => [t, i]));
export const datumLang = (datum) => new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' })
  .format(new Date(`${datum}T12:00:00Z`));

export function DayEntry({ datum }) {
  const api = useApi();
  const [teilen, setTeilen] = useState(false);
  const [offen, setOffen] = useState(null);
  const [blatt, setBlatt] = useState(null); // { eintrag } | { anwesend } | {}
  const [menue, setMenue] = useState(false);
  const [frage, setFrage] = useState(false);
  const [meldung, setMeldung] = useState('');
  const d = useLoad(async (quelle) => {
    const tag = await findTag(quelle, datum);
    const [abschnitte, anwesenheit, personen, firmen, gewerke, fotos, stellen, raeume, etagen] = await Promise.all([
      tag ? quelle.list('tag_abschnitte', { tag_id: tag.id }) : [], tag ? quelle.list('anwesenheit', { tag_id: tag.id }) : [],
      quelle.list('personen'), quelle.list('firmen'), quelle.list('kosten_gewerke'), quelle.list('fotos', { tag: datum }), quelle.list('stellen'),
      quelle.list('raeume'), quelle.list('etagen'),
    ]);
    return { tag, abschnitte, anwesenheit, personen: sortiert(personen), firmen: sortiert(firmen), gewerke: sortiert(gewerke), fotos, stellen, raeume, etagen };
  }, [datum]);
  const fotos = d.data?.fotos ?? [];
  const urls = useUrls(api, fotos.map((f) => f.key_vorschau));
  if (!d.data) return html`<p class="hinweis">Lädt …</p>`;
  const { tag, abschnitte, anwesenheit, personen, firmen, gewerke, stellen, raeume, etagen } = d.data;

  const gName = (id) => gewerke.find((g) => g.id === id)?.name;
  const ueberschrift = (a) => [artName(a.typ), gName(a.gewerk_id)].filter(Boolean).join(' · ');
  const eintraege = [...abschnitte].sort((a, b) => (REIHENFOLGE[a.typ] ?? 9) - (REIHENFOLGE[b.typ] ?? 9));
  const werName = (a) => (a.person_id ? personen.find((p) => p.id === a.person_id)?.name : firmen.find((f) => f.id === a.firma_id)?.name) ?? 'Unbekannt';
  const summe = anwesenheit.reduce((s, a) => s + (a.stunden ?? 0), 0);
  const gruppen = groupFotosByDay(fotos).get(datum) ?? [];
  // Wandnamen immer aus Raumform und Nordpfeil berechnen (wie Grundriss und Archiv)
  const stellenName = (id) => {
    if (!id) return 'Eingang';
    const s = stellen.find((x) => x.id === id); if (!s) return 'Stelle';
    const r = raeume.find((x) => x.id === s.raum_id);
    return r && s.seite ? wandTitel(r, { seite: s.seite, kante: s.kante }, etagen.find((e) => e.id === r.etage_id)) : s.name;
  };
  const text = () => [
    datumLang(datum), weatherText(tag?.wetter) && `Wetter: ${weatherText(tag.wetter)}`, '',
    ...eintraege.map((a) => `${ueberschrift(a)}: ${a.text}`),
    anwesenheit.length > 0 && `\nAnwesend: ${anwesenheit.map((a) => `${werName(a)}${a.stunden != null ? ` ${a.stunden} h` : ''}`).join(', ')}`,
  ].filter((z) => z !== false && z != null).join('\n').trim();
  const kopieren = async () => {
    setMenue(false);
    try { await navigator.clipboard.writeText(text()); setMeldung('Kopiert.'); } catch { setMeldung('Kopieren hat nicht geklappt.'); }
  };
  const tagLoeschen = async () => {
    setFrage(false);
    try {
      for (const a of abschnitte) await api.softDelete('tag_abschnitte', a.id);
      for (const a of anwesenheit) await api.softDelete('anwesenheit', a.id);
      setMeldung('Einträge in den Papierkorb gelegt.');
    } catch { setMeldung('Keine Verbindung – nicht alles wurde gelöscht. Bitte später nochmal versuchen.'); }
    d.reload();
  };

  return html`<article class="tag">
    <${UnterKopf} titel=${datumLang(datum)} zurueck="Tagebuch" href="#/tagebuch">
      ${fotos.length > 0 && html`<button class="pille" onClick=${() => setTeilen(true)}>Teilen</button>`}
      <div class="menue-anker">
        <button class="pille mehr rund" aria-label="Mehr" aria-expanded=${menue} onClick=${() => setMenue(!menue)}>⋯</button>
        ${menue && html`<${Menue} onClose=${() => setMenue(false)}>
          <button role="menuitem" onClick=${kopieren}>Text kopieren</button>
          <button role="menuitem" class="gefahr-text" disabled=${!abschnitte.length && !anwesenheit.length}
            onClick=${() => { setMenue(false); setFrage(true); }}>Tag löschen</button>
        <//>`}
      </div>
    <//>
    <${Wetter} tag=${tag} onSave=${async (t) => {
      const id = (await ensureTag(api, datum)).id;
      await api.update('tage', id, { wetter: { text: t }, wetter_manuell: true }); d.reload();
    }} />
    ${meldung && html`<p class="hinweis" role="status">${meldung}</p>`}

    <section class="eintraege">
      ${eintraege.length === 0 && html`<p class="leer">Noch nichts eingetragen.</p>`}
      ${eintraege.map((a) => html`<button class="karte eintrag-zeile" data-typ=${a.typ} onClick=${() => setBlatt({ eintrag: a })}>
        <small class="eintrag-art">${ueberschrift(a)}</small>
        <span class="eintrag-text">${a.text}</span>
        <small class="hinweis">${nameOf(a.erstellt_von, personen)}${a.geaendert_von && a.geaendert_von !== a.erstellt_von ? `, bearbeitet von ${nameOf(a.geaendert_von, personen)}` : ''}</small>
      </button>`)}
    </section>

    ${fotos.length > 0 && html`<section class="karte"><h3><${Symbol} name="kamera" size=${20} /> ${fotos.length} ${fotos.length === 1 ? 'Foto' : 'Fotos'}</h3>
      ${gruppen.map((g) => html`<div><h4>${stellenName(g.stelle_id)}</h4>
        <div class="foto-reihe">${g.fotos.map((f) => html`<img src=${urls[f.key_vorschau] ?? ''} alt="" loading="lazy" onClick=${() => setOffen(f)} />`)}</div></div>`)}
    </section>`}

    <section class="karte anwesend"><h3><${Symbol} name="personen" size=${20} /> Anwesend</h3>
      ${anwesenheit.length === 0 && html`<p class="leer">Niemand eingetragen.</p>`}
      ${anwesenheit.map((a) => html`<button class="anwesend-zeile" onClick=${() => setBlatt({ anwesend: a })}>
        <span class="flex1">${werName(a)}${gName(a.gewerk_id) ? html` <small class="hinweis">· ${gName(a.gewerk_id)}</small>` : ''}</span>
        <span>${a.stunden != null ? `${a.stunden} h` : '–'}</span></button>`)}
      ${summe > 0 && html`<div class="anwesend-summe"><span class="flex1">Summe</span><b>${summe} h</b></div>`}
    </section>

    <button class="fab breit primaer neuer-eintrag" onClick=${() => setBlatt({})}>＋ Eintrag</button>
    ${blatt && html`<${EintragBlatt} datum=${datum} eintrag=${blatt.eintrag ?? null} anwesend=${blatt.anwesend ?? null}
      onClose=${() => setBlatt(null)} onGespeichert=${d.reload} />`}
    ${frage && html`<${Bestaetigung} titel="Alle Einträge dieses Tages löschen?" text="Fotos bleiben. 90 Tage wiederherstellbar."
      onAbbrechen=${() => setFrage(false)} onJa=${tagLoeschen} />`}
    ${teilen && html`<${ShareDialog} fotos=${fotos} thumb=${(f) => urls[f.key_vorschau] ?? ''} onClose=${() => setTeilen(false)}
      onShare=${(auswahl) => shareFotos(auswahl, { getBlob: blobLoader(api) })} />`}
    ${offen && html`<${FotoAnsicht} foto=${offen} gewerke=${gewerke} onClose=${() => setOffen(null)} onChanged=${d.reload} />`}
  </article>`;
}

function Menue({ onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const weg = (e) => { if (ref.current && !ref.current.parentNode.contains(e.target)) onClose(); };
    const taste = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('pointerdown', weg); document.addEventListener('keydown', taste);
    return () => { document.removeEventListener('pointerdown', weg); document.removeEventListener('keydown', taste); };
  }, [onClose]);
  return html`<div class="menue rechts" role="menu" ref=${ref}>${children}</div>`;
}

function Wetter({ tag, onSave }) {
  const [edit, setEdit] = useState(false);
  const [text, setText] = useState('');
  const w = weatherText(tag?.wetter);
  return html`<p class="wetter"><${Symbol} name="wolke" size=${20} /> ${w || html`<span class="hinweis">Wetter wird beim ersten Eintrag geholt</span>`}
    ${w && html` <small class="hinweis">· ${tag?.wetter_manuell ? 'geändert' : 'automatisch'}</small>`}
    ${!edit && html` <button class="link" onClick=${() => { setText(tag?.wetter?.text ?? ''); setEdit(true); }}>ändern</button>`}
    ${edit && html`<span class="wetter-edit"><input name="wetter" value=${text} onInput=${(e) => setText(e.target.value)} />
      <button onClick=${async () => { await onSave(text.trim()); setEdit(false); }}>Übernehmen</button></span>`}
  </p>`;
}
