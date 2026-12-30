// Erzeugt die Icons der Rezepte-App (Teller auf kariertem Tuch) mit dem vorinstallierten Chromium.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const streifen = [0, 2, 4].map((i) => `<rect x="${i * 102.4}" width="102.4" height="512"/><rect y="${i * 102.4}" width="512" height="102.4"/>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="#fff"/><g fill="#2849a8" fill-opacity=".62">${streifen}</g>
<circle cx="256" cy="256" r="150" fill="#fff"/><circle cx="256" cy="256" r="104" fill="none" stroke="#2849a8" stroke-width="10"/></svg>`;
const b = await chromium.launch();
const p = await b.newPage();
for (const s of [192, 512]) {
  await p.setViewportSize({ width: s, height: s });
  await p.setContent(`<style>html,body{margin:0}</style>${svg.replace('<svg ', `<svg width="${s}" height="${s}" `)}`);
  await p.screenshot({ path: `rezepte/icons/icon-${s}.png` });
}
await b.close();
