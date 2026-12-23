// Pop-up „Neuer Eintrag“ bzw. Bearbeiten: Art wählen, Gewerk (freiwillig), Text – oder Anwesenheit mit Stunden.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { useApi } from '../data/api.js';
import { useLoad, sortiert } from './hooks.js';
import { ensureTag } from '../data/diary.js';
import { importFiles } from '../data/inbox.js';
import { formatTag } from '../lib/days.js';
import { ARTEN } from '../lib/tagebuch.js';
import { Blatt } from './Blatt.js';
import { Bestaetigung } from './Bestaetigung.js';
import { History } from './History.js';
import { pickFile } from './capture.js';
import { auswahlGewerke } from '../lib/zeitplan.js';
import { Symbol } from './symbole.js';

const KACHELN = [...ARTEN, ['anwesenheit', 'Anwesenheit']];
const DAUER = [['', 'Stunden –'], ['2', '2 h'], ['4', '4 h'], ['8', 'ganzer Tag'], ['frei', 'andere …']];
const werVon = (a) => (a?.person_id ? `person:${a.person_id}` : a?.firma_id ? `firma:${a.firma_id}` : '');

export function EintragBlatt({ datum, eintrag = null, anwesend = null, art = null, onClose, onGespeichert = () => {} }) {
  const api = useApi();
  const neu = !eintrag && !anwesend;
  const [typ, setTyp] = useState(eintrag?.typ ?? (anwesend ? 'anwesenheit' : art ?? 'arbeiten'));
  const [text, setText] = useState(eintrag?.text ?? '');
  const [gewerk, setGewerk] = useState((eintrag ?? anwesend)?.gewerk_id ?? '');
  const [wer, setWer] = useState(werVon(anwesend));
  const [stunden, setStunden] = useState(anwesend?.stunden ?? null);
  const [frei, setFrei] = useState(anwesend?.stunden != null && ![2, 4, 8].includes(anwesend.stunden));
  const [frage, setFrage] = useState(false);
  const [hinweis, setHinweis] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const d = useLoad(async (quelle) => {
    const [gewerke, personen, firmen] = await Promise.all([quelle.list('kosten_gewerke'), quelle.list('personen'), quelle.list('firmen')]);
    return { gewerke: sortiert(gewerke), personen: sortiert(personen), firmen: sortiert(firmen) };
  });
  const anw = typ === 'anwesenheit';
  const titel = eintrag ? 'Eintrag bearbeiten' : anwesend ? 'Anwesenheit' : 'Neuer Eintrag';

  const speichern = async (zu) => {
    setLaeuft(true);
    try {
      const tag = await ensureTag(api, datum);
      if (anw) {
        const [art2, id] = wer.split(':');
        const zeilen = await api.list('anwesenheit', { tag_id: tag.id });
        const andere = zeilen.find((a) => werVon(a) === wer && a.id !== anwesend?.id);
        if (anwesend) {
          // Bearbeiten: nicht auf jemanden umstellen, der an diesem Tag schon eine Zeile hat (sonst doppelte Stunden).
          if (andere) { setHinweis('Diese Person bzw. Firma ist an diesem Tag schon eingetragen – bitte dort ändern.'); return; }
          await api.update('anwesenheit', anwesend.id, { person_id: art2 === 'person' ? id : null, firma_id: art2 === 'firma' ? id : null, stunden, gewerk_id: gewerk || null });
        } else if (andere) {
          // Schon anwesend: nur ändern, was jetzt angegeben wurde; Leeres überschreibt nichts.
          const patch = { ...(stunden != null && { stunden }), ...(gewerk && { gewerk_id: gewerk }) };
          if (Object.keys(patch).length) await api.update('anwesenheit', andere.id, patch);
        } else await api.insert('anwesenheit', { tag_id: tag.id, [`${art2}_id`]: id, ...(stunden != null && { stunden }), ...(gewerk && { gewerk_id: gewerk }) });
      } else if (eintrag) {
        const geaendert = (eintrag.gewerk_id ?? '') !== gewerk;
        await api.update('tag_abschnitte', eintrag.id, { text: text.trim(), typ, ...(geaendert && { gewerk_id: gewerk || null }) });
      } else {
        await api.insert('tag_abschnitte', { tag_id: tag.id, typ, text: text.trim(), ...(gewerk && { gewerk_id: gewerk }) });
      }
      onGespeichert(); zu();
    } catch {
      setHinweis('Speichern hat nicht geklappt – keine Verbindung? Bitte später nochmal versuchen.');
    } finally { setLaeuft(false); }
  };
  const loeschen = async (zu) => {
    setFrage(false);
    try {
      if (anwesend) await api.softDelete('anwesenheit', anwesend.id); else await api.softDelete('tag_abschnitte', eintrag.id);
      onGespeichert(); zu();
    } catch { setHinweis('Löschen hat nicht geklappt – keine Verbindung? Bitte später nochmal versuchen.'); }
  };
  const foto = async () => {
    const datei = await pickFile({ kamera: true });
    if (!datei) return;
    try { await importFiles(api, [datei]); setHinweis('Foto liegt im Eingang und wird dort einsortiert.'); } catch (e) { setHinweis(`Foto nicht gespeichert: ${e.message}`); }
  };
  const bereit = anw ? !!wer : !!text.trim();
  const g = d.data;

  const ueber = (zu) => frage && html`<${Bestaetigung} titel=${anwesend ? 'Anwesenheit entfernen?' : 'Eintrag löschen?'} text="90 Tage wiederherstellbar."
    ja=${anwesend ? 'Entfernen' : 'Löschen'} onAbbrechen=${() => setFrage(false)} onJa=${() => loeschen(zu)} />`;

  return html`<${Blatt} titel=${titel} untertitel=${formatTag(datum)} onClose=${onClose} ueber=${ueber}
    rechts=${(zu) => html`<button type="button" class="primaer speichern" disabled=${!bereit || laeuft} onClick=${() => speichern(zu)}>Speichern</button>`}>${(zu) => html`<div class="eintrag-blatt">
    ${neu && html`<div class="kacheln-art">${KACHELN.map(([k, name]) => html`<button type="button" class=${`kachel-art art-${k}`} data-art=${k}
      aria-pressed=${typ === k ? 'true' : 'false'} onClick=${() => setTyp(k)}>${name}</button>`)}</div>`}
    ${!neu && !anw && html`<div class="kacheln-art">${ARTEN.map(([k, name]) => html`<button type="button" class=${`kachel-art klein art-${k}`} data-art-wahl=${k}
      aria-pressed=${typ === k ? 'true' : 'false'} onClick=${() => setTyp(k)}>${name}</button>`)}</div>`}
    <div class="feld-karte">${anw && g && html`<label>Wer<select name="wer" value=${wer} onChange=${(e) => setWer(e.target.value)}>
        <option value="">bitte wählen</option>
        ${g.personen.length > 0 && html`<optgroup label="Personen">${g.personen.map((p) => html`<option value=${`person:${p.id}`}>${p.name}</option>`)}</optgroup>`}
        ${g.firmen.length > 0 && html`<optgroup label="Firmen">${g.firmen.map((f) => html`<option value=${`firma:${f.id}`}>${f.name}</option>`)}</optgroup>`}
      </select></label>
      <label>Stunden (freiwillig)<select name="stunden" value=${frei ? 'frei' : stunden == null ? '' : String(stunden)} onChange=${(e) => {
        const v = e.target.value;
        if (v === 'frei') { setFrei(true); return; }
        setFrei(false); setStunden(v === '' ? null : Number(v));
      }}>${DAUER.map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select></label>
      ${frei && html`<input type="number" name="stunden-frei" min="0.5" max="24" step="0.5" placeholder="Stunden" value=${stunden ?? ''}
        onInput=${(e) => setStunden(e.target.value ? Number(e.target.value) : null)} />`}`}
    ${g && html`<label>Gewerk (freiwillig)<select name="gewerk" value=${gewerk} onChange=${(e) => setGewerk(e.target.value)}>
      <option value="">kein Gewerk</option>${auswahlGewerke(g.gewerke, [(eintrag ?? anwesend)?.gewerk_id]).map((x) => html`<option value=${x.id}>${x.name}</option>`)}</select></label>`}
    ${!anw && html`<div class="text-zeile">
      <textarea name="text" rows="4" placeholder="Was war heute? Tipp: Mikrofon der Tastatur zum Diktieren" value=${text}
        onInput=${(e) => setText(e.target.value)} />
      <button type="button" class="kamera" aria-label="Foto aufnehmen" onClick=${foto}><${Symbol} name="kamera" /></button>
    </div>`}</div>
    ${hinweis && html`<p class="hinweis" role="status">${hinweis}</p>`}
    ${eintrag && html`<details><summary>Verlauf</summary><${History} id=${eintrag.id} feld="text" /></details>`}
    ${(eintrag || anwesend) && html`<button type="button" class="gefahr loeschen" onClick=${() => setFrage(true)}>${anwesend ? 'Entfernen' : 'Löschen'}</button>`}
  </div>`}<//>`;
}
