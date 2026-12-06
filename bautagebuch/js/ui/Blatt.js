// Pop-up von unten (Bottom-Sheet): ✕, Tipp daneben, Escape, Zurück-Taste oder Ziehen am Griff schließen es.
// children darf eine Funktion (zu) => Inhalt sein, damit der Inhalt das Blatt selbst schließen kann (z. B. nach Speichern).
// ueber: Ebenen über dem Blatt (z. B. Bestätigung) – außerhalb des Blatts, sonst bezieht sich position:fixed auf das Blatt.
import { html } from '../vendor/htm.js';
import { useEffect, useRef } from '../vendor/preact.js';
import { useZurueck } from './hooks.js';

export function Blatt({ titel, untertitel = '', onClose, children, ueber = null }) {
  const zu = useZurueck(true, onClose);
  const zug = useRef(null);
  useEffect(() => {
    const taste = (e) => { if (e.key === 'Escape') zu(); };
    document.addEventListener('keydown', taste);
    return () => document.removeEventListener('keydown', taste);
  }, [zu]);
  const runter = (e) => { zug.current = e.clientY; try { e.currentTarget.setPointerCapture(e.pointerId); } catch {} };
  const los = (e) => { if (zug.current !== null && e.clientY - zug.current > 80) zu(); zug.current = null; };
  return html`<div class="blatt-hintergrund" onClick=${zu}></div>
    <section class="blatt" role="dialog" aria-label=${titel}>
      <div class="griff" onPointerDown=${runter} onPointerUp=${los} onPointerCancel=${() => { zug.current = null; }}></div>
      <div class="blatt-kopf">
        <div class="flex1"><b>${titel}</b>${untertitel && html`<div class="untertitel">${untertitel}</div>`}</div>
        <button class="schliessen" aria-label="Schließen" onClick=${zu}>✕</button>
      </div>
      ${typeof children === 'function' ? children(zu) : children}
    </section>
    ${typeof ueber === 'function' ? ueber(zu) : ueber}`;
}
