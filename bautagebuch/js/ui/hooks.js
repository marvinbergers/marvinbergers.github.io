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
    Promise.all(keys.filter(Boolean).map(async (k) => [k, await api.url(k)])).then((paare) => {
      if (aktiv) setUrls((alt) => ({ ...alt, ...Object.fromEntries(paare) }));
    });
    return () => { aktiv = false; };
  }, [sig]);
  return urls;
}

export const sortiert = (rows) => [...(rows ?? [])].sort((a, b) => (a.sortierung ?? 0) - (b.sortierung ?? 0) || `${a.name}`.localeCompare(`${b.name}`));
