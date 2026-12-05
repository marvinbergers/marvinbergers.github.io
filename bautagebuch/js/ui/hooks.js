import { useState, useEffect, useCallback, useRef } from '../vendor/preact.js';
import { useApi } from '../data/api.js';

/** Lädt Daten asynchron; die Ladefunktion bekommt die API als Parameter.
 *  Beim ersten Laden zeigt sie sofort den gespeicherten Stand (falls die API ihn kennt) und danach den frischen.
 *  reload() lädt nur frisch – damit gerade Gespeichertes nicht kurz von einem alten Stand überdeckt wird. */
export function useLoad(fn, deps = []) {
  const api = useApi();
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const lauf = useRef(0);
  const laden = useCallback(async (mitSpeicher) => {
    const nr = ++lauf.current;
    let frischDa = false;
    let ausSpeicher = false;
    const speicher = mitSpeicher && api?.gespeichert ? api.gespeichert() : null;
    if (speicher) {
      fn(speicher).then((data) => {
        if (nr !== lauf.current || frischDa) return;
        ausSpeicher = true;
        setState({ data, error: null, loading: false });
      }, () => {});
    }
    try {
      const data = await fn(api);
      frischDa = true;
      if (nr === lauf.current) setState({ data, error: null, loading: false });
    } catch (error) {
      frischDa = true;
      if (nr !== lauf.current) return;
      if (ausSpeicher) return; // alter Stand bleibt stehen
      setState({ data: null, error, loading: false });
    }
  }, [api, ...deps]);
  useEffect(() => { laden(true); }, [laden]);
  const reload = useCallback(() => laden(false), [laden]);
  return { ...state, reload };
}

/** Anzeige-URLs für Speicherschlüssel, gesammelt geladen. */
export function useUrls(api, keys) {
  const [urls, setUrls] = useState({});
  const sig = keys.filter(Boolean).join('|');
  useEffect(() => {
    let aktiv = true;
    const liste = [...new Set(keys.filter(Boolean))];
    const laden = api.urls ? api.urls(liste) : Promise.all(liste.map(async (k) => [k, await api.url(k)])).then(Object.fromEntries);
    laden.then((neu) => { if (aktiv) setUrls((alt) => ({ ...alt, ...neu })); }, () => {});
    return () => { aktiv = false; };
  }, [sig]);
  return urls;
}

export const sortiert = (rows) => [...(rows ?? [])].sort((a, b) => (a.sortierung ?? 0) - (b.sortierung ?? 0) || `${a.name}`.localeCompare(`${b.name}`));

let ebenenZaehler = 0;
// Zufälliger Teil je Laden: history.state überlebt ein Neuladen, ein reiner Zähler würde alte Einträge mit neuen verwechseln.
const ladeKennung = Math.random().toString(36).slice(2, 8);
// Beim Start eine verwaiste Ebene am aktuellen Eintrag entfernen (z. B. Neuladen bei offenem Raum).
if (typeof history !== 'undefined' && history.state?.ebene) history.replaceState(null, '');
/**
 * Offene Ebene (Raum, Pop-up) als Verlaufseintrag: Die Zurück-Taste schließt sie, verschachtelte Ebenen von innen nach außen.
 * Rückgabe zu(): zum Schließen per Knopf, baut den eigenen Verlaufseintrag wieder ab. Der Hash (Router) bleibt unberührt.
 */
export function useZurueck(aktiv, schliessen) {
  const id = useRef(null);
  if (id.current === null) id.current = `${ladeKennung}-${++ebenenZaehler}`;
  const zuRef = useRef(schliessen);
  zuRef.current = schliessen;
  useEffect(() => {
    if (!aktiv) return undefined;
    const meine = id.current;
    const tiefe = (history.state?.tiefe ?? 0) + 1; // innere Ebenen liegen tiefer im Verlauf
    history.pushState({ ebene: meine, tiefe }, '');
    let offen = true;
    // Schließen, sobald der Verlauf unter die eigene Ebene zurückgeht – nicht, wenn nur eine innere Ebene zugeht.
    const pop = () => { if (offen && (history.state?.tiefe ?? 0) < tiefe) { offen = false; zuRef.current(); } };
    window.addEventListener('popstate', pop);
    return () => {
      window.removeEventListener('popstate', pop);
      if (offen && history.state?.ebene === meine) history.back(); // anders geschlossen: eigenen Eintrag abbauen
    };
  }, [aktiv]);
  return useCallback(() => {
    if (history.state?.ebene === id.current) history.back();
    else zuRef.current();
  }, []);
}
