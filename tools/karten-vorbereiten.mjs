// Bereitet im Chat gelesene HelloFresh-Karten für die Rezepte-App vor (Import ohne die Edge Function).
// Aufruf: node tools/karten-vorbereiten.mjs <karten.json> <zielordner>
// karten.json: [{ vorn, hinten, roh }], roh im Format SCHEMA aus supabase/functions/karte-lesen/logic.ts,
// "foto" in Pixeln der Originaldatei. Ergebnis: <zielordner>/*.jpg und einfuegen.sql.
// Beides ist privat und gehört nie ins Repository. In einer Cloud-Sitzung mit Proxy: NODE_USE_ENV_PROXY=1.
import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { uebersetze } from '../supabase/functions/karte-lesen/logic.ts';
import { findeSeite } from '../supabase/functions/karte-lesen/website.ts';

const APP = join(dirname(fileURLToPath(import.meta.url)), '../rezepte');
const [quelle, ziel] = process.argv.slice(2).map((p) => resolve(p));
if (!ziel || ziel.startsWith(dirname(APP))) throw new Error('Zielordner außerhalb des Repositorys angeben');
mkdirSync(ziel, { recursive: true });
const { chromium } = createRequire(import.meta.url)('playwright');

const dateien = new Map();
const server = createServer((q, r) => {
  if (q.url === '/') { r.setHeader('content-type', 'text/html'); r.end('<p>'); return; }
  const f = dateien.get(q.url) ?? join(APP, q.url);
  r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'image/jpeg');
  createReadStream(f).on('error', () => { r.statusCode = 404; r.end(); }).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((ok) => server.once('listening', ok));
const adresse = (pfad) => { const u = `/datei/${dateien.size}`; dateien.set(u, pfad); return u; };
const browser = await chromium.launch();
const seite = await browser.newPage();
await seite.goto(`http://127.0.0.1:${server.address().port}/`);

const text = (t) => (t == null ? 'null' : `'${`${t}`.replaceAll("'", "''")}'`);
const json = (x) => `${text(JSON.stringify(x))}::jsonb`;
const liste = (l) => (l.length ? `array[${l.map(text).join(', ')}]::text[]` : "'{}'");
const zeilen = [];
for (const k of JSON.parse(readFileSync(quelle, 'utf8'))) {
  const e = uebersetze(k.roh);
  const web = await findeSeite(e.felder.titel, e.felder.zutaten, e.kcal);
  const bilder = [];
  for (const [i, url] of (web?.bilder ?? []).entries()) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) { const p = join(ziel, `web-${i}.tmp`); writeFileSync(p, Buffer.from(await r.arrayBuffer())); bilder.push(adresse(p)); }
  }
  const erg = await seite.evaluate(async ({ vorn, hinten, foto, bilder }) => {
    const B = await import('/js/lib/bild.js'); const V = await import('/js/lib/bildvergleich.js');
    const hole = (u) => fetch(u).then((r) => r.blob());
    const v = await hole(vorn); const aus = { karte_vorn: await B.karte(v) };
    if (hinten) aus.karte_hinten = await B.karte(await hole(hinten));
    let beste = { wert: V.GLEICH }; const werte = [];
    if (foto) {
      const p = await B.pixel(v, ...V.KARTE, foto);
      for (const u of bilder) { const wert = V.uebereinstimmung(p, await B.pixel(await hole(u), ...V.WEB)); werte.push(+wert.toFixed(2)); if (wert > beste.wert) beste = { wert, u }; }
      Object.assign(aus, beste.u ? await B.verkleinere(await hole(beste.u)) : await B.verkleinere(v, foto));
    }
    for (const n of Object.keys(aus)) aus[n] = await B.base64(aus[n]);
    return { aus, werte, vonWebsite: !!beste.u };
  }, { vorn: adresse(resolve(k.vorn)), hinten: k.hinten && adresse(resolve(k.hinten)), foto: e.foto, bilder });
  for (const i of (web?.bilder ?? []).keys()) rmSync(join(ziel, `web-${i}.tmp`), { force: true });
  const lege = (name, daten) => { if (daten) writeFileSync(join(ziel, name), Buffer.from(daten, 'base64')); return daten ? name : null; };
  const bild = `${randomUUID()}.jpg`; const { aus } = erg;
  const pfade = { bild: lege(bild, aus.gross), karte_vorn: lege(`${randomUUID()}.jpg`, aus.karte_vorn), karte_hinten: lege(`${randomUUID()}.jpg`, aus.karte_hinten) };
  lege(bild.replace('.jpg', '-k.jpg'), aus.klein);
  const f = e.felder; const hinweise = [...e.hinweise, ...(web?.abweichungen ?? [])];
  zeilen.push(`(${[text(f.titel), text(f.untertitel), "'hellofresh'", text(web?.link), f.portionen, f.dauer_min ?? 'null', liste(f.schlagworte), json(f.zutaten), json(f.schritte),
    text(pfade.bild), text(pfade.karte_vorn), text(pfade.karte_hinten), "'pruefen'", liste(hinweise)].join(', ')})`);
  console.log(`${f.titel}: Foto ${erg.vonWebsite ? 'Website' : 'Karte'} (Vergleich ${erg.werte.join(', ') || 'keiner'}), Hinweise: ${hinweise.join(' ') || 'keine'}`);
}
writeFileSync(join(ziel, 'einfuegen.sql'), `insert into rezepte(titel, untertitel, quelle, quell_link, portionen, dauer_min, schlagworte, zutaten, schritte, bild, karte_vorn, karte_hinten, status, hinweise) values\n${zeilen.join(',\n')}\nreturning id, titel;\n`);
await browser.close(); server.close();
