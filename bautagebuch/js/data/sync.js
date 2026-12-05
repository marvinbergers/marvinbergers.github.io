// Arbeitet die Warteschlange ab: Bild hochladen, Vorschau hochladen, Datensatz anlegen, Eintrag entfernen.
// Scheitert ein Schritt, bleibt der Eintrag für den nächsten Versuch liegen.

const KATEGORIE = ['stelle_id', 'gewerk_id', 'phase_id', 'notiz', 'checkpunkt'];

export async function syncOnce({ queue, sign, upload, insertFoto, updateFoto = async () => {}, ensureWand = null }) {
  let erledigt = 0; let fehler = 0; let letzterFehler = null;
  for (const item of await queue.pending()) {
    let schritt = 'Upload-Adresse holen';
    try {
      const d = item.datensatz;
      const [urlBild, urlVorschau] = await sign([
        { method: 'PUT', key: d.key_bild, contentType: 'image/jpeg' },
        { method: 'PUT', key: d.key_vorschau, contentType: 'image/jpeg' },
      ]);
      schritt = 'Bild hochladen';
      await upload(urlBild, item.bild, 'image/jpeg');
      schritt = 'Vorschau hochladen';
      await upload(urlVorschau, item.vorschau, 'image/jpeg');
      schritt = 'Datensatz anlegen';
      let zeile = d;
      if (d.wand) { // offline aufgenommen: Wand jetzt anlegen bzw. finden
        if (!ensureWand) throw new Error('Wand kann nicht angelegt werden');
        const { wand, ...rest } = d;
        const st = await ensureWand(wand); // null: Raum/Wand gibt es nicht mehr → Eingang
        zeile = { ...rest, stelle_id: st?.id ?? null };
      }
      try {
        await insertFoto(zeile);
      } catch (e) {
        if (e?.code !== '23505') throw e; // 23505 = Foto existiert schon (Duplikat) → gilt als erledigt
      }
      // Wurde während des Uploads Gewerk/Phase gewählt, die Änderung nachtragen.
      const jetzt = await queue.get?.(item.fotoId);
      if (jetzt && (jetzt.rev ?? 0) !== (item.rev ?? 0)) {
        await updateFoto(d.id, Object.fromEntries(KATEGORIE.map((k) => [k, jetzt.datensatz[k] ?? null])));
      }
      await queue.remove(item.fotoId);
      erledigt++;
    } catch (e) {
      fehler++;
      // Grund sichtbar machen (Anzeige oben in der App), statt still zu warten.
      letzterFehler = `${schritt}: ${e?.message ?? e}${e?.code ? ` (${e.code})` : ''}`;
    }
  }
  return { erledigt, fehler, letzterFehler };
}

let laeuft = false;
let timer = null;

/** Startet die Hintergrund-Synchronisierung: sofort, bei „online“ und alle 60 s, solange etwas wartet. */
export function startSync(deps, { intervallMs = 60_000, onChange = () => {} } = {}) {
  const run = async () => {
    if (laeuft) return;
    laeuft = true;
    let ergebnis = null;
    try {
      ergebnis = await syncOnce(deps);
    } catch (e) {
      ergebnis = { letzterFehler: `Warteschlange: ${e?.message ?? e}` };
    } finally {
      laeuft = false;
      const rest = await deps.queue.count();
      onChange(rest, rest > 0 ? ergebnis?.letzterFehler ?? null : null);
      clearTimeout(timer);
      if (rest > 0) timer = setTimeout(run, intervallMs);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('online', run);
    window.addEventListener('warteschlange', run);
  }
  run();
  return run;
}
