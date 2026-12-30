// Seiten und Bilder aus dem Internet holen: nur https, keine internen Adressen, Grenzen für Größe, Zeit und Weiterleitungen.
export const MAX_SEITE = 6_000_000;
export const MAX_BILD = 8_000_000;
export class Abgelehnt extends Error {}

/** Private, lokale und sonst nicht öffentliche IP-Adressen. */
export function internIp(ip: string): boolean {
  const v4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i);
  if (v4) {
    const [a, b] = v4.slice(1).map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
  }
  return !/^[23][0-9a-f]{3}:/i.test(ip);
}

/** Öffentliche https-Adresse oder null. IP-Adressen, Ports und Zugangsdaten in der Adresse sind nicht erlaubt. */
export function adresse(t: unknown, basis?: string): URL | null {
  if (typeof t !== 'string' || t.length > 2000) return null;
  let u: URL;
  try { u = new URL(t.trim().replace(/^http:\/\//i, 'https://'), basis); } catch { return null; }
  if (u.protocol !== 'https:' || u.port || u.username || u.password) return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!/^[a-z0-9.-]+\.[a-z][a-z0-9-]+$/.test(h) || /\.(local|localhost|internal|intranet|lan|home|corp|test|invalid|onion)$/.test(h) || /(^|\.)(supabase\.(co|com|in)|arpa)$/.test(h)) return null;
  return u;
}

async function pruefeDns(host: string) {
  const dns = (globalThis as any).Deno?.resolveDns;
  if (!dns) return;
  const ips = (await Promise.all(['A', 'AAAA'].map((art) => dns(host, art).catch(() => [])))).flat() as string[];
  if (ips.some(internIp)) throw new Abgelehnt('intern');
}

export async function hole(start: URL, max: number, accept: string, abbruch: AbortSignal): Promise<{ bytes: Uint8Array; typ: string; url: URL }> {
  let url = start;
  for (let n = 0; n < 5; n++) {
    await pruefeDns(url.hostname);
    const r = await fetch(url, { redirect: 'manual', signal: abbruch, headers: { Accept: accept, 'Accept-Language': 'de,en;q=0.7', 'User-Agent': 'Mozilla/5.0 (compatible; Rezepte/1.0)' } });
    if (r.status >= 300 && r.status < 400) {
      await r.body?.cancel();
      const weiter = adresse(r.headers.get('location'), url.href);
      if (!weiter) throw new Abgelehnt('Weiterleitung');
      url = weiter; continue;
    }
    if (!r.ok || !r.body) { await r.body?.cancel(); throw new Abgelehnt(`${r.status}`); }
    const teile: Uint8Array[] = []; let groesse = 0;
    for await (const t of r.body as any as AsyncIterable<Uint8Array>) {
      groesse += t.length;
      if (groesse > max) throw new Abgelehnt('zu groß');
      teile.push(t);
    }
    const bytes = new Uint8Array(groesse); let i = 0;
    for (const t of teile) { bytes.set(t, i); i += t.length; }
    return { bytes, typ: (r.headers.get('content-type') ?? '').toLowerCase(), url };
  }
  throw new Abgelehnt('Weiterleitungen');
}

export function alsText(bytes: Uint8Array, typ: string): string {
  const satz = typ.match(/charset="?([\w-]+)/)?.[1] ?? new TextDecoder('latin1').decode(bytes.subarray(0, 2048)).match(/<meta[^>]+charset=["']?([\w-]+)/i)?.[1] ?? 'utf-8';
  try { return new TextDecoder(satz).decode(bytes); } catch { return new TextDecoder().decode(bytes); }
}
