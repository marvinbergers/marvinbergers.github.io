// Beleg-Erkennung: Datei für die Edge Function „beleg-lesen“ vorbereiten (Fotos verkleinern, Base64).
import { browserDeps, targetSize } from './photo.js';

export const MAX_PDF = 8 * 1024 * 1024;
export const KANTE = 1600;
const ERLAUBT = ['image/jpeg', 'image/png', 'image/webp'];

async function base64(blob) {
  const puffer = blob.arrayBuffer ? await blob.arrayBuffer() : await new Promise((ok, nein) => {
    const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => nein(r.error); r.readAsArrayBuffer(blob);
  });
  const bytes = new Uint8Array(puffer);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** → { typ, daten } oder null (nicht lesbar / zu groß). */
export async function vorbereiten(datei, deps = browserDeps) {
  if (!datei) return null;
  if (datei.type === 'application/pdf') return datei.size > MAX_PDF ? null : { typ: 'application/pdf', daten: await base64(datei) };
  if (!`${datei.type}`.startsWith('image/')) return null;
  try {
    const bmp = await deps.decode(datei);
    const { w, h } = targetSize(bmp.width, bmp.height, KANTE);
    const klein = await deps.encode(bmp, w, h, 0.85);
    return { typ: 'image/jpeg', daten: await base64(klein) };
  } catch {
    return ERLAUBT.includes(datei.type) && datei.size <= MAX_PDF ? { typ: datei.type, daten: await base64(datei) } : null;
  }
}

/** Anfrage an die Function: nur ID, Name und Bereich der Gewerke. */
export const anfrage = (art, v, gewerke = []) => ({ ...v, art, gewerke: gewerke.map(({ id, name, bereich }) => ({ id, name, bereich })) });
