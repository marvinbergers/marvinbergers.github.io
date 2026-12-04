// Misst die Startzeit der App im Vorschau-Modus bei gedrosseltem Netz („Slow 4G“: 400 ms je Anfrage, 50 KB/s).
// Aufruf im Repository-Ordner: npm i --no-save playwright && node tools/messen/ladezeit.mjs
// Nutzt das installierte Chrome (kein Browser-Download). Gedrosselt wird im Server selbst, weil Chromes
// Netz-Drosselung Anfragen des Service Workers nicht erfasst: je Anfrage 400 ms Wartezeit, 50 KB/s.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 8099;
const BASE = `http://127.0.0.1:${PORT}/bautagebuch/?demo`;
const LAEUFE = Number(process.env.LAEUFE ?? 5);
const LATENZ_MS = 400;
const BYTE_JE_MS = 50;
const WURZEL = resolve('.');
const TYPEN = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
const warte = (ms) => new Promise((r) => setTimeout(r, ms));

const server = createServer(async (req, res) => {
  let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pfad.endsWith('/')) pfad += 'index.html';
  const datei = join(WURZEL, pfad);
  let inhalt = null;
  if (datei.startsWith(WURZEL)) inhalt = await readFile(datei).catch(() => null);
  await warte(LATENZ_MS + (inhalt ? inhalt.length / BYTE_JE_MS : 0));
  if (!inhalt) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPEN[extname(datei)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' }).end(inhalt);
}).listen(PORT, '127.0.0.1');
for (let i = 0; ; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch {}
  if (i > 50) throw new Error('Server startet nicht');
  await new Promise((r) => setTimeout(r, 200));
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const browser = await chromium.launch({ channel: 'chrome' });

async function neuerKontext() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  return { ctx, page };
}

async function bisSichtbar(page, laden) {
  const t0 = Date.now();
  await laden();
  await page.locator('.plan-inhalt').waitFor({ timeout: 120_000 });
  return Date.now() - t0;
}

const erst = [];
const wieder = [];
try {
  for (let i = 0; i < LAEUFE; i++) {
    const { ctx, page } = await neuerKontext();
    erst.push(await bisSichtbar(page, () => page.goto(BASE)));
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForTimeout(500);
    wieder.push(await bisSichtbar(page, () => page.reload()));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`Erstbesuch  Median ${median(erst)} ms  (${erst.join(', ')})`);
console.log(`Wiederkehr  Median ${median(wieder)} ms  (${wieder.join(', ')})`);
