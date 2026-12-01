// Schnittstelle für die Dokumentenablage: legt einen Beleg oder ein Angebot in der App an (ungeprüft).
// Aufruf: node tools/kosten/eintragen.mjs --json eintrag.json [--datei "C:\...\Rechnung.pdf"] [--aktualisieren]
// eintrag.json: { "typ": "beleg"|"angebot", "extern_id"?, "datum", "firma", "art"|"status", "gegenstand", "gewerk" (Name),
//   "partei" ("wir"|"eltern"|"gemeinsam" oder Anzeigename), "betrag", "lohnanteil"?, "faellig_am"?, "skonto_bis"?,
//   "betrag_skonto"?, "bezahlt_am"?, "bezahlt_von"?, "foerderfaehig"?, "notiz"? }
// Ausgabe (stdout, eine Zeile JSON): { "status": "neu"|"vorhanden"|"aktualisiert", "id": "…" }. Exitcode 0 = ok.
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verbinde, argument, schalter } from './verbindung.mjs';
import { speichere, parteiNamen } from './eintrag.mjs';

async function main() {
  const jsonPfad = argument('json');
  if (!jsonPfad) { console.error('Aufruf: node tools/kosten/eintragen.mjs --json <datei.json> [--datei <pdf/jpg>] [--aktualisieren]'); process.exit(2); }
  const roh = JSON.parse(readFileSync(jsonPfad, 'utf8').replace(/^\uFEFF/, ''));
  const typ = roh.typ === 'angebot' ? 'angebot' : 'beleg';
  const dateiPfad = argument('datei');
  if (dateiPfad && !roh.extern_id && !roh.dokument) roh.dokument = basename(dateiPfad);
  const { db, storage } = await verbinde();
  const datei = dateiPfad ? { name: basename(dateiPfad), bytes: readFileSync(dateiPfad) } : null;
  const ergebnis = await speichere({ db, storage, typ, roh, datei, gewerke: await db.list('kosten_gewerke'), namen: await parteiNamen(db), aktualisieren: schalter('aktualisieren') });
  console.log(JSON.stringify(ergebnis));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
