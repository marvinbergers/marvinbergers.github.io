// Gemeinsame Teile: Symbole, Foto mit Tuch als Ersatz, Zugriff auf den Store, kurze Meldungen.
import { html } from '../vendor/htm.js';
import { createContext, useContext, useEffect, useRef, useState } from '../vendor/preact.js';

const PFADE = {
  rezepte: 'M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v5H4zM14 15h6v5h-6z',
  neu: 'M12 5v14M5 12h14',
  mehr: 'M5 7h14M5 12h14M5 17h14',
  suche: 'M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM16 16l4.5 4.5',
  zurueck: 'M15 5l-7 7 7 7',
  stift: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  herz: 'M12 20C5 15 3.5 12 3.5 9A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 20.500 9c0 3-1.500 6-8.500 11z',
  kamera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 10a3.300 3.300 0 1 1 0 6.600 3.300 3.300 0 0 1 0-6.600z',
  zu: 'M6 6l12 12M18 6L6 18',
  minus: 'M6 12h12',
  vor: 'M9 5l7 7-7 7',
  woche: 'M4 6h16v14H4zM4 10.500h16M8.500 3.500V7M15.500 3.500V7',
  link: 'M10 14a4 4 0 0 0 6 .4l3-3a4.100 4.100 0 0 0-5.800-5.800l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4.100 4.100 0 0 0 5.800 5.800l1.500-1.500',
  korb: 'M4 9h16l-1.500 10h-13zM8.500 9L12 4l3.500 5M9.500 12.500v3M14.500 12.500v3',
  tonne: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13',
  laden: 'M12 4v11M7.500 11L12 15.500 16.500 11M5 19.500h14',
  glocke: 'M6.500 16.500V11a5.500 5.500 0 0 1 11 0v5.500l1.500 1H5zM10 20.500h4',
  uhr: 'M12 4.500a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM12 8.500v4.500l3 2',
  haken: 'M5 12.5l4.500 4.500L19 7.500',
  stern: 'M12 3.500l2.600 5.500 6 .8-4.400 4.100 1.100 6L12 17l-5.300 2.900 1.100-6L3.400 9.800l6-.8z',
};
export const Symbol = ({ name, voll }) => html`<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true" fill=${voll ? 'currentColor' : 'none'}
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d=${PFADE[name]} /></svg>`;

/** Portionen einstellen, 1 bis 20. */
export const Regler = ({ portionen, setze }) => html`<div class="regler" role="group" aria-label="Portionen">
  <button type="button" class="rund" aria-label="Weniger Portionen" disabled=${portionen <= 1} onClick=${() => setze(portionen - 1)}><${Symbol} name="minus" /></button>
  <span aria-live="polite"><b>${portionen}</b> ${portionen === 1 ? 'Portion' : 'Portionen'}</span>
  <button type="button" class="rund" aria-label="Mehr Portionen" disabled=${portionen >= 20} onClick=${() => setze(portionen + 1)}><${Symbol} name="neu" /></button></div>`;

export const StoreKontext = createContext(null);
/** Store; die Komponente zeichnet sich bei jeder Änderung neu. */
export function useStore() {
  const store = useContext(StoreKontext);
  const [, neu] = useState(0);
  useEffect(() => store.abonniere(() => neu((n) => n + 1)), [store]);
  return store;
}

/** Zeichnet neu, wenn sich etwas mit abonniere() ändert; x darf fehlen. */
export function useHoerer(x) {
  const [, neu] = useState(0);
  useEffect(() => x?.abonniere(() => neu((n) => n + 1)), [x]);
  return x;
}

const farbe = (id) => [...`${id}`].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;
/** Foto des Rezepts, erst geladen, wenn es in Sicht kommt; ohne Foto ein kariertes Tuch. */
export function Foto({ rezept, pfad, klasse = '' }) {
  const store = useContext(StoreKontext);
  const el = useRef(null);
  const [url, setUrl] = useState(null);
  useEffect(() => {
    setUrl(null);
    if (!pfad) return undefined;
    let da = true;
    const hole = () => store.bild(pfad).then((u) => da && setUrl(u), () => {});
    if (typeof IntersectionObserver === 'undefined') { hole(); return () => { da = false; }; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { io.disconnect(); hole(); } }, { rootMargin: '400px' });
    io.observe(el.current);
    return () => { da = false; io.disconnect(); };
  }, [pfad]);
  return html`<div ref=${el} class=${`foto ${klasse} ${pfad ? '' : `tuch tuch-${farbe(rezept.id)}`}`}>${url && html`<img src=${url} alt="" />`}</div>`;
}

let zeige = () => {};
let uhr;
/** Kurze Meldung unten, auf Wunsch mit einer Aktion, z. B. { text: 'Rückgängig', tun }. */
export const melde = (text, aktion = null) => { clearTimeout(uhr); zeige({ text, aktion }); uhr = setTimeout(() => zeige(null), aktion ? 8000 : 4000); };
export function Meldung() {
  const [m, setM] = useState(null);
  zeige = setM;
  return html`<div class="meldung-platz" role="status">${m && html`<div class="meldung">${m.text}
    ${m.aktion && html`<button type="button" onClick=${() => { zeige(null); m.aktion.tun(); }}>${m.aktion.text}</button>`}</div>`}</div>`;
}
/** Führt eine Aktion aus und meldet Fehler verständlich. */
export const versuche = (p, was) => p.catch(() => melde(`${was} hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.`));
