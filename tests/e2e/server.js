import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

export const BASE = 'http://127.0.0.1:8099/bautagebuch/';
let srv;
export async function startServer() {
  // node direkt statt npx: läuft so auch unter Windows ohne Shell.
  srv = spawn(process.execPath, [require.resolve('http-server/bin/http-server'), '.', '-p', '8099', '-a', '127.0.0.1', '-c-1', '-s'], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server startet nicht');
}
export function stopServer() { srv?.kill(); }
export async function openPage(opts = {}) {
  // PW_CHANNEL=chrome nutzt das installierte Chrome statt eines heruntergeladenen Browsers.
  const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  const ctx = await browser.newContext({ deviceScaleFactor: 1, ...opts });
  const page = await ctx.newPage();
  return { browser, ctx, page };
}

/**
 * Wartet, bis der Grundriss bedienbar ist: Raumpunkte sind da und die Planfläche liegt zweimal hintereinander gleich
 * (direkt nach dem Erscheinen rückt sie noch, z. B. wenn der Kopf fertig aufgebaut ist). Ohne das trifft ein Tipp
 * an einer berechneten Stelle manchmal daneben.
 */
export async function planBereit(page) {
  await page.locator('.raum-punkt').first().waitFor();
  const flaeche = page.locator('.plan-inhalt');
  let vorher = null;
  for (let i = 0; i < 40; i++) {
    const b = await flaeche.boundingBox();
    const jetzt = b && `${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.width)},${Math.round(b.height)}`;
    if (jetzt && jetzt === vorher) return b;
    vorher = jetzt; await page.waitForTimeout(50);
  }
  return flaeche.boundingBox();
}
