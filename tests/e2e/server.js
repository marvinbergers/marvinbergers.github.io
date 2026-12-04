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
