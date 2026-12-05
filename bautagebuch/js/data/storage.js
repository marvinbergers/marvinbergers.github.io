// Zugriff auf den privaten R2-Bucket über die Edge Function r2-sign.
import { R2_SIGN_FUNCTION } from '../config.js';

const cache = new Map(); // key → { url, bis }
const CACHE_MS = 240_000;
const MAX_OPS = 50; // Grenze der Edge Function r2-sign

export function makeSign(supabase) {
  return async function sign(ops) {
    const { data, error } = await supabase.functions.invoke(R2_SIGN_FUNCTION, { body: { ops } });
    if (error) throw error;
    return data.urls;
  };
}

export async function upload(url, blob, contentType) {
  const r = await fetch(url, { method: 'PUT', body: blob, headers: { 'Content-Type': contentType } });
  if (!r.ok) {
    // R2 nennt den Grund im XML, z. B. InvalidAccessKeyId oder SignatureDoesNotMatch.
    const code = (await r.text().catch(() => '')).match(/<Code>([^<]+)<\/Code>/)?.[1];
    throw new Error(`Upload fehlgeschlagen (${r.status}${code ? ` ${code}` : ''})`);
  }
}

/** Signierte Lese-URL, 4 Minuten zwischengespeichert (gültig sind sie 5). */
export async function signedUrl(sign, key, jetzt = Date.now()) {
  const c = cache.get(key);
  if (c && c.bis > jetzt) return c.url;
  const [url] = await sign([{ method: 'GET', key }]);
  cache.set(key, { url, bis: jetzt + CACHE_MS });
  return url;
}

/** Signierte Lese-URLs für viele Schlüssel: nur fehlende werden signiert, in Paketen zu höchstens 50. */
export async function signedUrls(sign, keys, jetzt = Date.now()) {
  const ergebnis = {};
  const fehlend = [];
  for (const key of new Set(keys)) {
    const c = cache.get(key);
    if (c && c.bis > jetzt) ergebnis[key] = c.url; else fehlend.push(key);
  }
  const pakete = [];
  for (let i = 0; i < fehlend.length; i += MAX_OPS) pakete.push(fehlend.slice(i, i + MAX_OPS));
  await Promise.all(pakete.map(async (paket) => {
    const urls = await sign(paket.map((key) => ({ method: 'GET', key })));
    paket.forEach((key, i) => { cache.set(key, { url: urls[i], bis: jetzt + CACHE_MS }); ergebnis[key] = urls[i]; });
  }));
  return ergebnis;
}
