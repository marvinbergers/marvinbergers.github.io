// Zustand der App: zuerst der im Gerät gespeicherte Stand, dann der frische vom Server.
// Kleine Änderungen (Favorit, Sterne, Notiz, Wochenplan) gelten sofort und werden der Reihe nach übertragen, notfalls später.
import { haengeAn, spaeter, vomServer, wende } from './aenderung.js';
const SCHLUESSEL = 'rezepte-daten'; const OFFEN = 'rezepte-offen';
const WARTE = 20_000;
const LEER = { ich: null, nutzer: [], rezepte: [], bewertungen: [], notizen: [], plan: [] };

export function neuerStore(api, ablage = globalThis.localStorage) {
  let server = LEER; // letzter bekannter Serverstand
  let daten = LEER; // dazu die offenen Änderungen
  let offen = []; let laeuft = null; let uhr = null; let live = null;
  let geladen = false;
  let fehler = null;
  let laufend = null;
  let aenderungen = 0; // eine Änderung während des Ladens darf der ältere Serverstand nicht überdecken
  const hoerer = new Set();
  const merke = () => { try { ablage?.setItem(SCHLUESSEL, JSON.stringify(server)); } catch { /* Speicher voll: dann eben ohne */ } };
  const melde = () => hoerer.forEach((f) => f());
  const merkeOffen = () => { try { if (offen.length) ablage?.setItem(OFFEN, JSON.stringify({ ich: server.ich, offen })); else ablage?.removeItem(OFFEN); } catch { /* dann nur bis zum Schließen */ } };
  const zeige = () => { daten = offen.reduce((d, op) => wende(d, op), server); melde(); };
  const setze = (teil) => { aenderungen++; server = { ...server, ...teil }; merke(); zeige(); };
  const ersetze = (r) => setze({ rezepte: [...server.rezepte.filter((x) => x.id !== r.id), r] });
  const meine = (id) => daten.bewertungen.find((b) => b.rezept_id === id && b.nutzer_id === daten.ich);
  const bilder = new Map();
  let abgelehnt = () => {};
  const netzDa = () => globalThis.navigator?.onLine !== false;

  async function uebertrage() {
    if (laeuft) return;
    clearTimeout(uhr);
    while (offen.length && netzDa()) {
      const op = offen[0]; laeuft = op; let frist;
      try {
        const zeile = await Promise.race([api.aendere(op), new Promise((_, nein) => { frist = setTimeout(() => nein(new Error('zu langsam')), WARTE); })]);
        if (laeuft !== op) return; // inzwischen abgemeldet
        server = wende(server, op, zeile);
      } catch (e) {
        if (laeuft !== op) return;
        if (spaeter(e)) { laeuft = null; uhr = setTimeout(uebertrage, WARTE); break; }
        abgelehnt(op);
      } finally { clearTimeout(frist); }
      laeuft = null; offen = offen.filter((o) => o !== op);
      aenderungen++; merke(); merkeOffen(); zeige();
    }
  }
  const aendere = (op) => { offen = haengeAn(offen, op, laeuft); merkeOffen(); zeige(); uebertrage(); };
  const jetzt = () => new Date().toISOString();

  return {
    get daten() { return daten; }, get geladen() { return geladen; }, get fehler() { return fehler; }, get offen() { return offen.length; },
    /** f(op): Der Server hat eine Änderung endgültig abgelehnt, sie ist zurückgenommen. */
    beiAblehnung(f) { abgelehnt = f; },
    abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    ausGeraet(ich) {
      try {
        const alt = JSON.parse(ablage?.getItem(SCHLUESSEL) ?? 'null');
        if (alt?.ich === ich) {
          server = { ...LEER, ...alt }; geladen = true;
          const o = JSON.parse(ablage.getItem(OFFEN) ?? 'null'); if (o?.ich === ich) offen = o.offen;
          zeige();
        }
      } catch { /* unlesbar: frisch laden */ }
    },
    laden() {
      uebertrage();
      laufend ??= (async () => {
        // Antwortet niemand, soll der Hinweis nicht erst nach einer Minute kommen.
        const langsam = setTimeout(() => { fehler = new Error('keine Antwort'); melde(); }, 5000);
        try {
          let vorher; let neu;
          do { vorher = aenderungen; neu = await api.laden(); } while (vorher !== aenderungen);
          server = { ...LEER, ...neu }; geladen = true; fehler = null; merke();
        } catch (e) { fehler = e; }
        clearTimeout(langsam); laufend = null; zeige();
      })();
      return laufend;
    },
    /** Änderungen vom anderen Gerät sofort übernehmen. */
    lausche() {
      let bald;
      const ende = api.lausche?.((m) => {
        if (m.tabelle !== 'rezepte') { aenderungen++; server = vomServer(server, m); merke(); zeige(); return; }
        // Große Felder fehlen in der Meldung manchmal, deshalb Rezepte frisch holen; das eigene Speichern ist schon da.
        if (server.rezepte.some((r) => r.id === m.neu?.id && r.geaendert_am === m.neu.geaendert_am)) return;
        clearTimeout(bald); bald = setTimeout(() => { aenderungen++; this.laden(); }, 400);
      }, () => this.laden());
      live = () => { clearTimeout(bald); ende?.(); };
    },
    meine,
    rezept: (id) => daten.rezepte.find((r) => r.id === id && !r.geloescht_am),
    aktive: () => daten.rezepte.filter((r) => !r.geloescht_am && r.status !== 'pruefen'),
    /** Importierte Karten, die noch niemand durchgesehen hat; älteste zuerst. */
    zuPruefen: () => daten.rezepte.filter((r) => !r.geloescht_am && r.status === 'pruefen').sort((a, b) => `${a.erstellt_am}`.localeCompare(`${b.erstellt_am}`)),
    karteLesen: (blobs) => api.karteLesen(blobs),
    bringFreigabe: (satz) => api.bringFreigabe(satz),
    linkLesen: (quelle) => api.linkLesen(quelle),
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
    bewerten(id, teil) {
      const { favorit = false, sterne = null } = { ...meine(id), ...teil };
      aendere({ art: 'bewerten', satz: { rezept_id: id, nutzer_id: daten.ich, favorit, sterne } });
    },
    notiz(rezept_id, text) { aendere({ art: 'notiz', satz: { id: crypto.randomUUID(), rezept_id, text, name: daten.name ?? null, erstellt_am: jetzt() } }); },
    notizWeg(id) { aendere({ art: 'notizWeg', id }); },
    /** Gerichte eines Tages, ohne gelöschte Rezepte. */
    plan: (tag) => daten.plan.filter((p) => p.datum === tag).sort((a, b) => `${a.erstellt_am}`.localeCompare(`${b.erstellt_am}`))
      .flatMap((p) => { const rezept = daten.rezepte.find((r) => r.id === p.rezept_id && !r.geloescht_am); return rezept ? [{ ...p, rezept }] : []; }),
    einplanen(datum, rezept_id, portionen) {
      const satz = { id: crypto.randomUUID(), datum, rezept_id, portionen, erstellt_am: jetzt() };
      aendere({ art: 'planen', satz });
      return satz;
    },
    planPortionen(id, portionen) { aendere({ art: 'portionen', id, portionen }); },
    planWeg(id) { aendere({ art: 'planWeg', id }); },
    bild(pfad) {
      if (!bilder.has(pfad)) {
        const p = api.bild(pfad).then((b) => URL.createObjectURL(b));
        p.catch(() => bilder.delete(pfad)); // später erneut versuchen
        bilder.set(pfad, p);
      }
      return bilder.get(pfad);
    },
    async vergessen() {
      live?.(); live = null; clearTimeout(uhr); laeuft = null; offen = []; server = LEER; daten = LEER; geladen = false;
      try { ablage?.removeItem(SCHLUESSEL); ablage?.removeItem(OFFEN); } catch { /* egal */ }
      await api.vergessen?.();
    },
  };
}
