// Ein Foto aus dem Eingang groß: wischen zum Blättern, direkt einsortieren oder in den Papierkorb.
import { html } from '../vendor/htm.js';
import { useState, useEffect, useRef, useContext } from '../vendor/preact.js';
import { ApiContext } from '../data/api.js';
import { useUrls, useZurueck } from './hooks.js';
import { Bestaetigung } from './Bestaetigung.js';

const zweistellig = (n) => String(n).padStart(2, '0');
function zeitText(f) {
  if (f.aufgenommen_am) {
    const t = Object.fromEntries(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
      .formatToParts(new Date(f.aufgenommen_am)).map((p) => [p.type, p.value]));
    return `${t.day}.${t.month}. ${t.hour}:${t.minute}`;
  }
  if (!f.tag) return '';
  const [, m, d] = f.tag.split('-');
  return `${zweistellig(d)}.${zweistellig(m)}.`;
}

export function EingangVollbild({ fotos, startId, onClose, onEinsortieren, onLoeschen }) {
  const api = useContext(ApiContext);
  const zu = useZurueck(true, onClose);
  const [aktuellId, setAktuellId] = useState(startId);
  const [frage, setFrage] = useState(false);
  const [fehler, setFehler] = useState('');
  const start = useRef(null);
  const gefunden = fotos.findIndex((f) => f.id === aktuellId);
  const i = gefunden < 0 ? Math.min(fotos.length - 1, 0) : gefunden;
  const foto = fotos[i];
  const urls = useUrls(api, [foto?.key_bild, foto?.key_vorschau]);

  const gehe = (schritt) => {
    const ziel = fotos[i + schritt];
    if (ziel) { setAktuellId(ziel.id); setFehler(''); }
  };
  useEffect(() => {
    const taste = (e) => {
      if (frage) return;
      if (e.key === 'ArrowRight') gehe(1);
      else if (e.key === 'ArrowLeft') gehe(-1);
    };
    document.addEventListener('keydown', taste);
    return () => document.removeEventListener('keydown', taste);
  });

  if (!foto) return null;
  const loeschen = async () => {
    setFrage(false);
    const naechstes = fotos[i + 1] ?? fotos[i - 1];
    try { await onLoeschen(foto); } catch {
      setFehler('Keine Verbindung – das Foto wurde nicht gelöscht. Bitte später nochmal versuchen.');
      return;
    }
    setFehler('');
    if (naechstes) setAktuellId(naechstes.id); else zu();
  };
  const runter = (e) => { start.current = { x: e.clientX, y: e.clientY }; };
  const hoch = (e) => {
    const s = start.current; start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) gehe(dx < 0 ? 1 : -1);
  };

  return html`<div class="vollbild" role="dialog" aria-label="Foto">
    <div class="vollbild-kopf">
      <button type="button" class="schliessen" aria-label="Schließen" onClick=${zu}>✕</button>
      <span class="zaehler">${i + 1} / ${fotos.length}</span>
      <span class="zeit">${zeitText(foto)}</span>
    </div>
    <img class="vollbild-bild" src=${urls[foto.key_bild] ?? urls[foto.key_vorschau] ?? ''} alt="" draggable=${false} onDragStart=${(e) => e.preventDefault()}
      onPointerDown=${runter} onPointerUp=${hoch} onPointerCancel=${() => { start.current = null; }} />
    ${fotos.length > 1 && html`<p class="wischhinweis">‹ wischen für das nächste Foto ›</p>`}
    ${fehler && html`<p class="vollbild-fehler" role="alert">${fehler}</p>`}
    <div class="vollbild-knoepfe">
      <button type="button" class="primaer" onClick=${() => onEinsortieren(foto)}>Einsortieren …</button>
      <button type="button" class="papierkorb" onClick=${() => setFrage(true)}>In den Papierkorb</button>
    </div>
    ${frage && html`<${Bestaetigung} titel="Foto in den Papierkorb?" text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setFrage(false)} onJa=${loeschen} />`}
  </div>`;
}
