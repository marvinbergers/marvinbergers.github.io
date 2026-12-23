// Pop-up von unten (Bottom-Sheet): ✕, Tipp daneben, Escape, Zurück-Taste oder Wischen nach unten am Kopf (Griff + Titel) schließen es.
// children darf eine Funktion (zu) => Inhalt sein, damit der Inhalt das Blatt selbst schließen kann (z. B. nach Speichern).
// rechts: Hauptaktion oben rechts im Kopf, z. B. „Speichern“ (Element oder Funktion (zu) => Element); bleibt so auch über der Tastatur sichtbar.
// ueber: Ebenen über dem Blatt (z. B. Bestätigung) – außerhalb des Blatts, sonst bezieht sich position:fixed auf das Blatt.
import { html } from '../vendor/htm.js';
import { useEffect, useLayoutEffect, useRef, useState } from '../vendor/preact.js';
import { useZurueck } from './hooks.js';
import { Symbol } from './symbole.js';

// Stapel offener Blätter: nur das oberste ist sichtbar, es zeigt statt ✕ einen Pfeil zurück zum Blatt darunter.
// Solange eines offen ist, steht die Hauptseite fest (sonst scrollt sie beim Wischen im Blatt mit, v. a. auf dem iPhone).
const stapel = [];
let sperrY = null;
const sichtbar = () => { for (let i = stapel.length - 1; i >= 0; i--) if (stapel[i].el && !stapel[i].el.isConnected) stapel.splice(i, 1); };
function sperren() {
  if (sperrY != null) return;
  sperrY = window.scrollY || 0;
  document.documentElement.classList.add('blatt-offen');
  document.documentElement.style.setProperty('--sperr-y', `${Math.max(0, sperrY - (document.querySelector('.demo')?.offsetHeight ?? 0))}px`); // Kopfzeile bleibt an ihrem Platz (über ihr liegt nur der Vorschau-Streifen)
  Object.assign(document.body.style, { position: 'fixed', top: `-${sperrY}px`, left: '0', right: '0' });
}
function freigeben(zurueckScrollen = true) {
  if (sperrY == null) return;
  const y = sperrY; sperrY = null;
  document.documentElement.classList.remove('blatt-offen');
  Object.assign(document.body.style, { position: '', top: '', left: '', right: '' });
  if (!zurueckScrollen) return;
  window.scrollTo(0, y);
  // Schließen über den Verlauf (history.back): der Browser setzt die Position danach auf den Stand beim Öffnen (0) – nochmal nachziehen.
  const nach = () => requestAnimationFrame(() => window.scrollTo(0, y));
  window.addEventListener('popstate', nach, { once: true });
  setTimeout(() => { window.removeEventListener('popstate', nach); window.scrollTo(0, y); }, 60);
}
const melden = () => stapel.forEach((x, i) => x.lage(i === stapel.length - 1, i > 0 ? stapel[i - 1].titel : null));

/** Weich schließen: Das Blatt ist sofort weg, eine Kopie ohne Funktion gleitet noch hinaus. */
function ausgleiten(el) {
  if (!el?.isConnected || !globalThis.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (el.style.getPropertyValue('--zug')) return; // schon weggewischt
  const kopie = el.cloneNode(true);
  const felder = el.querySelectorAll('input, select, textarea');
  kopie.querySelectorAll('input, select, textarea').forEach((f, i) => { if (f.type !== 'file') f.value = felder[i].value; f.removeAttribute('name'); });
  kopie.classList.add('geht'); kopie.inert = true;
  kopie.setAttribute('aria-hidden', 'true'); kopie.removeAttribute('role');
  document.body.parentNode.appendChild(kopie); // neben <body>: der wird beim Freigeben verschoben
  kopie.scrollTop = el.scrollTop;
  setTimeout(() => kopie.remove(), 230);
}

export function Blatt({ titel, untertitel = '', onClose, children, ueber = null, rechts = null }) {
  const zu = useZurueck(true, onClose);
  const blatt = useRef(null);
  const [lage, setLage] = useState({ oben: true, unter: null });
  const eintrag = useRef(null);
  if (!eintrag.current) eintrag.current = { titel, el: null, lage: (oben, unter) => setLage((a) => (a.oben === oben && a.unter === unter ? a : { oben, unter })) };
  eintrag.current.titel = titel;
  useLayoutEffect(() => {
    eintrag.current.el = blatt.current;
    sichtbar();
    if (!stapel.length) freigeben(false); // Reste ohne sauberes Schließen
    stapel.push(eintrag.current);
    sperren(); melden();
    return () => {
      if (stapel.at(-1) === eintrag.current) ausgleiten(blatt.current);
      const i = stapel.indexOf(eintrag.current);
      if (i >= 0) stapel.splice(i, 1);
      sichtbar(); melden();
      if (!stapel.length) freigeben();
    };
  }, []);
  const zug = useRef(null); // { y, t, dy } während des Ziehens
  useEffect(() => {
    const taste = (e) => { if (e.key === 'Escape' && stapel.at(-1) === eintrag.current) zu(); };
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
  const verdeckt = lage.oben ? '' : ' verdeckt';
  return html`<div class=${`blatt-hintergrund${verdeckt}`} onClick=${zu}></div>
    <section class=${`blatt${verdeckt}`} role="dialog" aria-label=${titel} aria-hidden=${lage.oben ? undefined : 'true'} ref=${blatt}>
      <div class="blatt-zug" onPointerDown=${runter} onPointerMove=${zieh} onPointerUp=${los} onPointerCancel=${abbruch}>
        <div class="griff"></div>
        <div class="blatt-kopf">
          ${lage.unter ? html`<button type="button" class="rund blatt-zurueck" aria-label=${`Zurück zu ${lage.unter}`} onClick=${zu}><${Symbol} name="zurueck" /></button>`
            : html`<button type="button" class="rund schliessen" aria-label="Schließen" onClick=${zu}><${Symbol} name="zu" /></button>`}
          <div class="blatt-titel"><b>${titel}</b>${untertitel && html`<div class="untertitel">${untertitel}</div>`}</div>
          <div class="blatt-rechts">${typeof rechts === 'function' ? rechts(zu) : rechts}</div>
        </div>
      </div>
      <div class="blatt-inhalt">${typeof children === 'function' ? children(zu) : children}</div>
    </section>
    ${typeof ueber === 'function' ? ueber(zu) : ueber}`;
}
