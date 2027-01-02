// Fotos aller Rezepte auf dem Gerät halten. Beim ersten Mal per Knopf, danach kommen neue von selbst dazu.
import { kachel } from '../lib/bild.js';
const SCHLUESSEL = 'rezepte-vorrat';

export function neuerVorrat(store, api, ablage = globalThis.localStorage) {
  let an = ablage?.getItem(SCHLUESSEL) === '1';
  let da = null; let laeuft = false; let gestoert = false; let gesehen = null; let beendet = false;
  const fehlt = new Set(); // gibt es auf dem Server nicht
  const hoerer = new Set(); const melde = () => hoerer.forEach((f) => f());
  const mitFoto = () => store.daten.rezepte.filter((r) => !r.geloescht_am && r.bild);
  const teile = (r) => [r.bild, kachel(r.bild)];
  const offen = (r) => teile(r).filter((p) => !da?.has(p) && !fehlt.has(p));

  async function gleiche() {
    if (laeuft || beendet || !store.daten.rezepte.length) return;
    laeuft = true; gestoert = false; gesehen = store.daten.rezepte;
    try {
      da = await api.bilderDa();
      const gebraucht = new Set(store.daten.rezepte.flatMap((r) => [...(r.bild ? teile(r) : []), r.karte_vorn, r.karte_hinten]));
      const alt = [...da].filter((p) => !gebraucht.has(p));
      if (alt.length) { await api.bilderWeg(alt); alt.forEach((p) => da.delete(p)); }
      melde();
      const liste = an ? mitFoto().flatMap(offen) : [];
      const hole = async () => {
        while (liste.length && !gestoert && !beendet) {
          const p = liste.shift();
          try { await api.bild(p); da.add(p); } catch (e) { if (['404', '400'].includes(`${e?.statusCode ?? e?.status}`)) fehlt.add(p); else gestoert = true; }
          melde();
        }
      };
      await Promise.all([hole(), hole(), hole()]);
    } catch { gestoert = true; }
    laeuft = false; if (gestoert) gesehen = null; melde();
    if (!gestoert && gesehen !== store.daten.rezepte) gleiche();
  }
  const ab = store.abonniere(() => { if (store.daten.rezepte !== gesehen && !store.fehler) gleiche(); });
  if (store.geladen) gleiche();
  return {
    abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    /** { an, laeuft, gestoert, gesamt, fertig } in Rezepten; fertig ist null, solange nachgesehen wird. */
    get stand() { const r = mitFoto(); return { an, laeuft, gestoert, gesamt: r.length, fertig: da && r.filter((x) => !offen(x).length).length }; },
    async lade() {
      an = true; try { ablage?.setItem(SCHLUESSEL, '1'); } catch { /* dann beim nächsten Mal wieder per Knopf */ }
      globalThis.navigator?.storage?.persist?.().catch(() => {}); // Gerät soll die Daten nicht von selbst aufräumen
      await gleiche();
    },
    beende() { beendet = true; ab(); try { ablage?.removeItem(SCHLUESSEL); } catch { /* egal */ } },
  };
}
