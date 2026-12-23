// Einzelnes Foto groß, mit Angaben, Verlauf und Löschen (= Papierkorb).
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { Symbol } from './symbole.js';
import { useApi } from '../data/api.js';
import { useUrls, useZurueck } from './hooks.js';
import { History } from './History.js';
import { CategoryPicker } from './CategoryPicker.js';
import { setzeKategorie } from './capture.js';
import { auswahlGewerke } from '../lib/zeitplan.js';
import { Bestaetigung } from './Bestaetigung.js';

export function FotoAnsicht({ foto: fotoStart, gewerke = [], phasen = [], onClose, onChanged = () => {} }) {
  const api = useApi();
  const [foto, setFoto] = useState(fotoStart);
  const [aendern, setAendern] = useState(false);
  const urls = useUrls(api, [foto.key_bild]);
  const [frage, setFrage] = useState(false);
  const [verlauf, setVerlauf] = useState(false);
  const zu = useZurueck(true, onClose); // Zurück-Taste schließt zuerst das Foto
  const g = gewerke.find((x) => x.id === foto.gewerk_id)?.name; const p = phasen.find((x) => x.id === foto.phase_id)?.name;
  return html`<div class="dialog karte foto-ansicht" role="dialog" aria-label="Foto">
    <div class="zeile"><b>${foto.tag}${foto.datum_geschaetzt ? ' (Datum geschätzt)' : ''}</b><button class="nur-symbol" aria-label="Schließen" onClick=${zu}><${Symbol} name="zu" size=${20} /></button></div>
    ${urls[foto.key_bild] && html`<img class="gross-bild" src=${urls[foto.key_bild]} alt="" />`}
    <p class="hinweis">${[g, p].filter(Boolean).join(' · ') || 'Noch nicht einsortiert'}${foto.checkpunkt ? ` · ${foto.checkpunkt}` : ''}</p>
    ${foto.notiz && html`<p>${foto.notiz}</p>`}
    ${aendern && html`<${CategoryPicker} gewerke=${auswahlGewerke(gewerke, [foto.gewerk_id])} phasen=${phasen}
      start=${{ gewerk_id: foto.gewerk_id, phase_id: foto.phase_id, notiz: foto.notiz ?? '' }}
      onComplete=${async (felder) => {
        const neu = { gewerk_id: felder.gewerk_id, phase_id: felder.phase_id, notiz: felder.notiz || null };
        await setzeKategorie(api, foto.id, neu);
        setFoto({ ...foto, ...neu }); setAendern(false); onChanged();
      }} />`}
    <div class="knopfgitter klein">
      ${!aendern && html`<button onClick=${() => setAendern(true)}>Gewerk/Phase ändern</button>`}
      <button onClick=${() => setVerlauf(!verlauf)}>Verlauf</button>
      <button onClick=${() => setFrage(true)}>Löschen</button>
    </div>
    ${verlauf && html`<${History} id=${foto.id} />`}
    ${frage && html`<${Bestaetigung} titel="Foto in den Papierkorb?" text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setFrage(false)} onJa=${async () => { await api.softDelete('fotos', foto.id); onChanged(); onClose(); }} />`}
  </div>`;
}
