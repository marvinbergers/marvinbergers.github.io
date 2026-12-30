// Zählt die Service-Worker-Version hoch, wenn sich App-Dateien geändert haben.
// Aufruf im Repository-Ordner nach jeder Änderung an bautagebuch/ oder rezepte/: node tools/sw-version.mjs
// Ohne neue Version laden die Handys weiter die alte App aus dem Speicher (sw.js: Speicher zuerst).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const ordner = (app) => fileURLToPath(new URL(`../${app}/`, import.meta.url));

/** CACHE-Nummer, Inhalts-Hash und Dateiliste aus sw.js. */
export function swLesen(text) {
  const nummer = Number(text.match(/const CACHE = '[a-z]+-v(\d+)';/)?.[1]);
  const inhalt = text.match(/const INHALT = '([0-9a-f]*)';/)?.[1] ?? null;
  const liste = text.slice(text.indexOf('const SHELL = ['), text.indexOf('];', text.indexOf('const SHELL = [')));
  const dateien = [...liste.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((d) => d !== './');
  return { nummer, inhalt, dateien };
}

/** Hash über alle Dateien der App-Hülle und den Service Worker selbst (ohne CACHE/INHALT), Zeilenenden vereinheitlicht. */
export function inhaltsHash(app = 'bautagebuch') {
  const APP = ordner(app);
  const sw = readFileSync(join(APP, 'sw.js'), 'utf8');
  const h = createHash('sha256');
  for (const d of swLesen(sw).dateien) {
    h.update(d);
    const daten = readFileSync(join(APP, d));
    h.update(/\.(png|jpg|woff2)$/.test(d) ? daten : daten.toString('utf8').replace(/\r\n/g, '\n'));
  }
  h.update(sw.replace(/\r\n/g, '\n').replace(/const CACHE = '[^']*';/, '').replace(/const INHALT = '[^']*';/, ''));
  return h.digest('hex').slice(0, 16);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  for (const app of ['bautagebuch', 'rezepte']) {
    const SW = join(ordner(app), 'sw.js');
    const text = readFileSync(SW, 'utf8');
    const { nummer, inhalt } = swLesen(text);
    const neu = inhaltsHash(app);
    if (neu === inhalt) { console.log(`Unverändert: ${app}-v${nummer}`); continue; }
    writeFileSync(SW, text
      .replace(/const CACHE = '[a-z]+-v\d+';/, `const CACHE = '${app}-v${nummer + 1}';`)
      .replace(/const INHALT = '[0-9a-f]*';/, `const INHALT = '${neu}';`));
    console.log(`Neue Version: ${app}-v${nummer + 1}`);
  }
}
