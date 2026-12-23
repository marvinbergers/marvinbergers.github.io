// Ablauf des Abgleichs. Datenbank, OneDrive, R2 und Claude kommen von außen (deps), damit alles in Node testbar ist.
// Löscht, verschiebt und benennt nie etwas um.
import { darfLesen, dateiname, doppeltVerdacht, endung, siehtNachBelegAus, MAX_BYTES, TYP } from './logic.ts';

/** Netz, Auslastung, Anmeldung: Lauf abbrechen, später nochmal; zählt nicht als Fehlversuch der Datei. */
export class Voruebergehend extends Error {}

export const JE_LAUF = 3; export const JE_TAG = 30; const VERSUCHE = 3; const KOPIEN = 5;
const TABELLEN = ['kosten_belege', 'kosten_angebote'];
const text = (e: unknown) => `${(e as any)?.message ?? e}`.slice(0, 200);

export async function gleicheAb(d: any) {
  const zeilen: any[] = await d.db.dateien();
  const merke = async (z: any) => {
    const r = await d.db.merke(z);
    const i = zeilen.findIndex((x) => x.id === r.id);
    if (i < 0) zeilen.push(r); else zeilen[i] = r;
    return r;
  };
  const zuItem = (id: string) => zeilen.find((z) => z.item_id === id);
  const eintraege: Record<string, any[]> = {};
  for (const t of TABELLEN) eintraege[t] = await d.db.eintraege(t);
  const dateien: any[] = [];
  for (const o of ['rechnungen', 'angebote', 'eingang']) dateien.push(...await d.od.liste(o));
  const ergebnis = { eingetragen: 0, abgelegt: 0 };

  // Erster Lauf: Bestand merken. Der Eingang bleibt offen, dort warten nur neue Dokumente.
  if (!d.start) {
    for (const f of dateien) if (f.ordner !== 'eingang' && !zuItem(f.id)) await merke({ item_id: f.id, name: f.name, ordner: f.ordner, stand: 'bestand' });
    for (const t of TABELLEN) for (const e of eintraege[t]) {
      if (e.dokument_key && !zeilen.some((z) => z.dokument_key === e.dokument_key)) await merke({ dokument_key: e.dokument_key, name: e.dokument_name, stand: 'bestand' });
    }
    await d.db.erststandFertig();
    return ergebnis;
  }

  const fehlversuch = (alt: any, basis: any, e: unknown) => {
    if (e instanceof Voruebergehend) throw e;
    const versuche = (alt?.versuche ?? 0) + 1;
    return merke({ ...basis, ...(alt ? { id: alt.id } : {}), versuche, stand: versuche >= VERSUCHE ? 'pruefen' : 'fehler', fehler: text(e) });
  };

  // Prüfsummen vorhandener App-Dokumente nachtragen; vorher wird nichts Neues gelesen, sonst entstünden Doppelte.
  const ohneSumme = zeilen.filter((z) => z.dokument_key && !z.sha256 && z.stand === 'bestand');
  for (const z of ohneSumme.slice(0, KOPIEN)) {
    try { await merke({ id: z.id, sha256: await d.sha(await d.r2.laden(z.dokument_key)) }); }
    catch (e) { await fehlversuch(z, {}, e); }
  }
  if (ohneSumme.length > KOPIEN) return ergebnis;

  // ---- App → OneDrive ----
  let kopien = 0;
  for (const t of TABELLEN) for (const e of eintraege[t]) {
    if (!e.dokument_key || e.geloescht_am || kopien >= KOPIEN) continue;
    const alt = zeilen.find((z) => z.dokument_key === e.dokument_key);
    if (alt && alt.stand !== 'fehler') continue;
    kopien++;
    const basis = { dokument_key: e.dokument_key, name: e.dokument_name, eintrag_tabelle: t, eintrag_id: e.id };
    try {
      const b = await d.r2.laden(e.dokument_key);
      const sha256 = await d.sha(b);
      const gleich = zeilen.find((z) => z.sha256 === sha256 && z.id !== alt?.id);
      if (gleich) {
        await merke(gleich.dokument_key || alt ? { ...basis, ...(alt ? { id: alt.id } : {}), sha256, stand: 'doppelt', fehler: null } : { ...basis, id: gleich.id });
        continue;
      }
      const ordner = t === 'kosten_angebote' ? 'angebote' : 'rechnungen';
      const name = dateiname(t, e);
      let r: any = null;
      for (let nr = 1; nr <= 9; nr++) {
        const n = nr === 1 ? name : name.replace(/(\.[^.]+)$/, ` (${nr})$1`);
        r = await d.od.hochladen(ordner, n, b, TYP[endung(name)] ?? 'application/octet-stream');
        if (!r.konflikt || await d.sha(await d.od.laden(r.id)) === sha256) break;
        r = null;
      }
      if (!r) throw new Error('Zu viele Dateien mit gleichem Namen');
      const vorhanden = alt ?? zuItem(r.id);
      await merke({ ...basis, ...(vorhanden ? { id: vorhanden.id } : {}), item_id: r.id, name: r.name, ordner, sha256, stand: 'abgelegt', fehler: null });
      ergebnis.abgelegt++;
    } catch (x) { await fehlversuch(alt, basis, x); }
  }

  // ---- OneDrive → App ----
  let gelesen = 0;
  for (const f of dateien) {
    if (gelesen >= JE_LAUF || d.heuteGelesen + gelesen >= JE_TAG) break;
    const alt = zuItem(f.id);
    if ((alt && alt.stand !== 'fehler') || !darfLesen(f)) continue;
    if (d.jetzt().getTime() - Date.parse(f.geaendert) < 120_000) continue; // wird vielleicht noch hochgeladen
    const basis: any = { item_id: f.id, name: f.name, ordner: f.ordner, ...(alt ? { id: alt.id } : {}) };
    try {
      if (endung(f.name) === 'heic') throw Object.assign(new Error('HEIC-Fotos kann ich nicht lesen, bitte als JPG oder PDF ablegen'), { endgueltig: true });
      if (f.groesse > MAX_BYTES) throw Object.assign(new Error('Datei ist größer als 8 MB'), { endgueltig: true });
      const extern_id = `od:${f.id}`;
      const schon = TABELLEN.map((t) => ({ t, e: eintraege[t].find((x) => x.extern_id === extern_id) })).find((x) => x.e);
      const b = await d.od.laden(f.id);
      const sha256 = await d.sha(b);
      if (schon) { await merke({ ...basis, sha256, dokument_key: schon.e.dokument_key ?? null, eintrag_tabelle: schon.t, eintrag_id: schon.e.id, stand: 'eingetragen', fehler: null }); continue; }
      const gleich = zeilen.find((z) => z.sha256 === sha256 && z.id !== alt?.id);
      if (gleich) {
        await merke(gleich.item_id || alt ? { ...basis, sha256, stand: 'doppelt', fehler: null } : { ...basis, id: gleich.id });
        continue;
      }
      gelesen++;
      const r = await d.lies({ bytes: b, typ: TYP[endung(f.name)], name: f.name, gewerke: await d.db.gewerke() });
      if (!r.passt) {
        // Ein übersehener Beleg soll auffallen; Pläne und Gutachten im selben Ordner nicht.
        const auffaellig = f.ordner !== 'eingang' && siehtNachBelegAus(f.name);
        await merke({ ...basis, sha256, gelesen_am: d.jetzt().toISOString(), stand: auffaellig ? 'pruefen' : 'kein_beleg', fehler: auffaellig ? 'Nicht als Rechnung oder Angebot zum Umbau erkannt' : null });
        continue;
      }
      const tabelle = r.typ === 'angebot' ? 'kosten_angebote' : 'kosten_belege';
      const zwilling = doppeltVerdacht(r.felder, eintraege[tabelle]);
      const jahr = `${r.felder.datum ?? d.jetzt().toISOString()}`.slice(0, 4);
      const dokument_key = `belege/${jahr}/${crypto.randomUUID()}.${endung(f.name)}`;
      await d.r2.put(dokument_key, b, TYP[endung(f.name)]);
      const neu = await d.db.insert(tabelle, { ...r.felder, geprueft: false, extern_id, dokument_key, dokument_name: f.name,
        notiz: zwilling ? `Möglicherweise doppelt: gleicher Betrag wie ${zwilling.firma}${zwilling.datum ? ` vom ${zwilling.datum}` : ''}` : null });
      eintraege[tabelle].push(neu);
      await merke({ ...basis, sha256, dokument_key, eintrag_tabelle: tabelle, eintrag_id: neu.id, gelesen_am: d.jetzt().toISOString(), stand: 'eingetragen', fehler: null });
      ergebnis.eingetragen++;
    } catch (e: any) {
      if (e?.endgueltig) await merke({ ...basis, stand: 'pruefen', fehler: text(e) });
      else { await fehlversuch(alt, { ...basis, gelesen_am: d.jetzt().toISOString() }, e); }
    }
  }
  return ergebnis;
}
