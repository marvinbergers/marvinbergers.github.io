// Pop-up von unten (Bottom-Sheet): ✕, Tipp daneben, Escape, Zurück-Taste oder Wischen nach unten am Kopf (Griff + Titel) schließen es.
// children darf eine Funktion (zu) => Inhalt sein, damit der Inhalt das Blatt selbst schließen kann (z. B. nach Speichern).
// ueber: Ebenen über dem Blatt (z. B. Bestätigung) – außerhalb des Blatts, sonst bezieht sich position:fixed auf das Blatt.
import { html } from '../vendor/htm.js';
import { useEffect, useRef } from '../vendor/preact.js';
import { useZurueck } from './hooks.js';

export function Blatt({ titel, untertitel = '', onClose, children, ueber = null }) {
  const zu = useZurueck(true, onClose);
  const blatt = useRef(null);
  const zug = useRef(null); // { y, t, dy } während des Ziehens
  useEffect(() => {
    const taste = (e) => { if (e.key === 'Escape') zu(); };
    document.addEventListener('keydown', taste);
    return () => document.removeEventListener('keydown', taste);
  }, [zu]);
  // Das Blatt folgt dem Finger; weit genug (80 px) oder schnell genug gewischt → zu, sonst federt es zurück.
  const runter = (e) => {
    if (e.target.closest('button, a, input, select, textarea')) return;
    zug.current = { y: e.clientY, t: e.timeStamp, dy: 0 };
    blatt.current?.classList.add('zieht');
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  };
  const zieh = (e) => {
    if (!zug.current) return;
    zug.current.dy = Math.max(0, e.clientY - zug.current.y);
    blatt.current?.style.setProperty('--zug', `${zug.current.dy}px`);
  };
  const los = (e) => {
    const z = zug.current; zug.current = null;
    blatt.current?.classList.remove('zieht');
    if (!z) return;
    const dy = Math.max(0, e.clientY - z.y);
    const tempo = dy / Math.max(1, e.timeStamp - z.t); // px je ms
    if (dy > 80 || (dy > 30 && tempo > 0.5)) { zu(); return; }
    blatt.current?.style.removeProperty('--zug');
  };
  const abbruch = () => { zug.current = null; blatt.current?.classList.remove('zieht'); blatt.current?.style.removeProperty('--zug'); };
  return html`<div class="blatt-hintergrund" onClick=${zu}></div>
    <section class="blatt" role="dialog" aria-label=${titel} ref=${blatt}>
      <div class="blatt-zug" onPointerDown=${runter} onPointerMove=${zieh} onPointerUp=${los} onPointerCancel=${abbruch}>
        <div class="griff"></div>
        <div class="blatt-kopf">
          <div class="flex1"><b>${titel}</b>${untertitel && html`<div class="untertitel">${untertitel}</div>`}</div>
          <button class="schliessen" aria-label="Schließen" onClick=${zu}>✕</button>
        </div>
      </div>
      ${typeof children === 'function' ? children(zu) : children}
    </section>
    ${typeof ueber === 'function' ? ueber(zu) : ueber}`;
}
