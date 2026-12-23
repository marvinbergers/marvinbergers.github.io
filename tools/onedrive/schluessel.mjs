// Erzeugt einmalig ONEDRIVE_SCHLUESSEL und ONEDRIVE_RUF in tools/export/.env (zeigt sie nie an, überschreibt nichts).
import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const datei = fileURLToPath(new URL('../export/.env', import.meta.url));
const alt = readFileSync(datei, 'utf8');
for (const [k, w] of [['ONEDRIVE_SCHLUESSEL', randomBytes(32).toString('base64')], ['ONEDRIVE_RUF', randomBytes(32).toString('hex')]]) {
  if (new RegExp(`^${k}=`, 'm').test(alt)) { console.log(`${k}: schon vorhanden`); continue; }
  appendFileSync(datei, `${readFileSync(datei, 'utf8').endsWith('\n') ? '' : '\n'}${k}=${w}\n`); console.log(`${k}: angelegt`);
}
