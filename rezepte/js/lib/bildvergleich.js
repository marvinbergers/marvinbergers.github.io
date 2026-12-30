// Zeigen zwei Fotos dasselbe Bild? Das Kartenfoto ist abfotografiert und anders zugeschnitten als das der Website,
// deshalb wird es über viele Ausschnitte geschoben und grob (24 × 18 Felder) nach Farben verglichen.
const FB = 24; const FH = 18;
export const WEB = [120, 80]; // Größe der Website-Fassung (3:2)
export const KARTE = [96, 72];
/** Gemessen: dasselbe Bild ab 0,88, ein anderes Gericht höchstens 0,41. */
export const GLEICH = 0.75;

function felder({ b, rgba }, x0, y0, w, h) {
  const v = new Float64Array(FB * FH * 3); const n = new Float64Array(FB * FH);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = Math.floor((y * FH) / h) * FB + Math.floor((x * FB) / w); const p = ((y0 + y) * b + x0 + x) * 4;
    n[f]++; v[f * 3] += rgba[p]; v[f * 3 + 1] += rgba[p + 1]; v[f * 3 + 2] += rgba[p + 2];
  }
  const mittel = [0, 0, 0];
  for (let i = 0; i < v.length; i++) { v[i] /= n[Math.floor(i / 3)] || 1; mittel[i % 3] += v[i] / (FB * FH); }
  let laenge = 0;
  for (let i = 0; i < v.length; i++) { v[i] -= mittel[i % 3]; laenge += v[i] * v[i]; }
  laenge = Math.sqrt(laenge) || 1;
  return v.map((x) => x / laenge);
}

/** Beste Übereinstimmung, -1 bis 1. */
export function uebereinstimmung(karte, web) {
  const seite = karte.b / karte.h;
  const proben = [0, 0.04, 0.08].map((r) => { const x = Math.round(karte.b * r); const y = Math.round(karte.h * r); return felder(karte, x, y, karte.b - 2 * x, karte.h - 2 * y); });
  let beste = -1;
  for (let h = Math.round(web.h * 0.6); h <= web.h; h += 4) {
    const w = Math.round(h * seite);
    for (let x = 0; x + w <= web.b; x += 4) for (let y = 0; y + h <= web.h; y += 4) {
      const f = felder(web, x, y, w, h);
      for (const p of proben) { let s = 0; for (let i = 0; i < f.length; i++) s += f[i] * p[i]; if (s > beste) beste = s; }
    }
  }
  return beste;
}
