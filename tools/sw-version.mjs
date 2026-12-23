// Zählt die Service-Worker-Version hoch, wenn sich App-Dateien geändert haben.
// Aufruf im Repository-Ordner nach jeder Änderung an bautagebuch/: node tools/sw-version.mjs
// Ohne neue Version laden die Handys weiter die alte App aus dem Speicher (sw.js: Speicher zuerst).
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const APP = fileURLToPath(new URL('../bautagebuch/', import.meta.url));
const SW = join(APP, 'sw.js');

/** CACHE-Nummer, Inhalts-Hash und Dateiliste aus sw.js. */
export function swLesen(text) {
  const nummer = Number(text.match(/const CACHE = 'bautagebuch-v(\d+)';/)?.[1]);
  const inhalt = text.match(/const INHALT = '([0-9a-f]*)';/)?.[1] ?? null;
  const liste = text.slice(text.indexOf('const SHELL = ['), text.indexOf('];', text.indexOf('const SHELL = [')));
  const dateien = [...liste.matchAll(/'([^']+)'/g)].map((m) => m[1]).filter((d) => d !== './');
  return { nummer, inhalt, dateien };
}

/** Hash über alle Dateien der App-Hülle und den Service Worker selbst (ohne CACHE/INHALT), Zeilenenden vereinheitlicht. */
export function inhaltsHash() {
  const sw = readFileSync(SW, 'utf8');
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
  const text = readFileSync(SW, 'utf8');
  const { nummer, inhalt } = swLesen(text);
  const neu = inhaltsHash();
  if (neu === inhalt) {
    console.log(`Unverändert: bautagebuch-v${nummer}`);
  } else {
    const ersetzt = text
      .replace(/const CACHE = 'bautagebuch-v\d+';/, `const CACHE = 'bautagebuch-v${nummer + 1}';`)
      .replace(/const INHALT = '[0-9a-f]*';/, `const INHALT = '${neu}';`);
    writeFileSync(SW, ersetzt);
    console.log(`Neue Version: bautagebuch-v${nummer + 1}`);
  }
}
