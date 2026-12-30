// Zustand der App: zuerst der im Gerät gespeicherte Stand, dann der frische vom Server.
const SCHLUESSEL = 'rezepte-daten';
const LEER = { ich: null, nutzer: [], rezepte: [], bewertungen: [], notizen: [] };

export function neuerStore(api, ablage = globalThis.localStorage) {
  let daten = LEER;
  let geladen = false;
  let fehler = null;
  let laufend = null;
  let aenderungen = 0; // eine Änderung während des Ladens darf der ältere Serverstand nicht überdecken
  const hoerer = new Set();
  const merke = () => { try { ablage?.setItem(SCHLUESSEL, JSON.stringify(daten)); } catch { /* Speicher voll: dann eben ohne */ } };
  const melde = () => hoerer.forEach((f) => f());
  const setze = (teil) => { aenderungen++; daten = { ...daten, ...teil }; merke(); melde(); };
  const ersetze = (r) => setze({ rezepte: [...daten.rezepte.filter((x) => x.id !== r.id), r] });
  const meine = (id) => daten.bewertungen.find((b) => b.rezept_id === id && b.nutzer_id === daten.ich);
  const bilder = new Map();

  return {
    get daten() { return daten; }, get geladen() { return geladen; }, get fehler() { return fehler; },
    abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    ausGeraet(ich) {
      try {
        const alt = JSON.parse(ablage?.getItem(SCHLUESSEL) ?? 'null');
        if (alt?.ich === ich) { daten = { ...LEER, ...alt }; geladen = true; }
      } catch { /* unlesbar: frisch laden */ }
    },
    laden() {
      laufend ??= (async () => {
        try {
          let vorher; let neu;
          do { vorher = aenderungen; neu = await api.laden(); } while (vorher !== aenderungen);
          daten = { ...LEER, ...neu }; geladen = true; fehler = null; merke();
        } catch (e) { fehler = e; }
        laufend = null; melde();
      })();
      return laufend;
    },
    meine,
    rezept: (id) => daten.rezepte.find((r) => r.id === id && !r.geloescht_am),
    aktive: () => daten.rezepte.filter((r) => !r.geloescht_am && r.status !== 'pruefen'),
    /** Importierte Karten, die noch niemand durchgesehen hat; älteste zuerst. */
    zuPruefen: () => daten.rezepte.filter((r) => !r.geloescht_am && r.status === 'pruefen').sort((a, b) => `${a.erstellt_am}`.localeCompare(`${b.erstellt_am}`)),
    karteLesen: (blobs) => api.karteLesen(blobs),
    bringFreigabe: (satz) => api.bringFreigabe(satz),
    webFoto: (url, breite) => api.webFoto(url, breite),
    geloeschte: () => daten.rezepte.filter((r) => r.geloescht_am),
    async speichern(id, felder, stand, foto, karten) {
      const altesBild = daten.rezepte.find((r) => r.id === id)?.bild;
      const r = await api.speichern(id, felder, stand, foto, karten);
      if (altesBild && altesBild !== r.bild) api.bildWeg(altesBild);
      ersetze(r);
      return r;
    },
    async papierkorb(id, hinein) { ersetze(await api.papierkorb(id, hinein)); },
    /** Sofort sichtbar; scheitert das Speichern, kommt der alte Stand zurück. */
    async bewerten(id, teil) {
      const alt = meine(id);
      const neu = { favorit: false, sterne: null, ...alt, ...teil, rezept_id: id, nutzer_id: daten.ich };
      const mit = (b) => setze({ bewertungen: [...daten.bewertungen.filter((x) => x !== meine(id)), ...(b ? [b] : [])] });
      mit(neu);
      try { mit(await api.bewerten(id, neu)); } catch (e) { mit(alt); throw e; }
    },
    async notiz(id, text) { const n = await api.notiz(id, text); setze({ notizen: [...daten.notizen, n] }); },
    async notizWeg(id) { await api.notizWeg(id); setze({ notizen: daten.notizen.filter((n) => n.id !== id) }); },
    bild(pfad) {
      if (!bilder.has(pfad)) {
        const p = api.bild(pfad).then((b) => URL.createObjectURL(b));
        p.catch(() => bilder.delete(pfad)); // später erneut versuchen
        bilder.set(pfad, p);
      }
      return bilder.get(pfad);
    },
    async vergessen() { daten = LEER; geladen = false; try { ablage?.removeItem(SCHLUESSEL); } catch { /* egal */ } await api.vergessen?.(); },
  };
}
