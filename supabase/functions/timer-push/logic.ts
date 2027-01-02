// Web-Push ohne Bibliothek: Nachricht verschlüsseln (RFC 8291, aes128gcm) und Absender ausweisen (RFC 8292, VAPID).
const text = new TextEncoder();
type Bytes = Uint8Array<ArrayBuffer>;
export const b64u = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...(b instanceof Uint8Array ? b : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const ausB64u = (s: string): Bytes => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (z) => z.charCodeAt(0));
const kette = (...t: Uint8Array[]): Bytes => { const g = new Uint8Array(t.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of t) { g.set(x, p); p += x.length; } return g; };
const P256 = { name: 'ECDH', namedCurve: 'P-256' };

async function hkdf(salz: Bytes, von: Bytes, info: Bytes, laenge: number): Promise<Bytes> {
  const k = await crypto.subtle.importKey('raw', von, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salz, info }, k, laenge * 8));
}

/** paar und salz nur im Test vorgeben. */
export async function verschluessele(klartext: string, geraet: { p256dh: string; auth: string }, paar?: CryptoKeyPair, salz: Bytes = crypto.getRandomValues(new Uint8Array(16))): Promise<Bytes> {
  const eigen = paar ?? await crypto.subtle.generateKey(P256, true, ['deriveBits']) as CryptoKeyPair;
  const von = new Uint8Array(await crypto.subtle.exportKey('raw', eigen.publicKey));
  const an = ausB64u(geraet.p256dh);
  const anKey = await crypto.subtle.importKey('raw', an, P256, false, []);
  const geheim = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: anKey }, eigen.privateKey, 256));
  const ikm = await hkdf(ausB64u(geraet.auth), geheim, kette(text.encode('WebPush: info\0'), an, von), 32);
  const schluessel = await crypto.subtle.importKey('raw', await hkdf(salz, ikm, text.encode('Content-Encoding: aes128gcm\0') as Bytes, 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salz, ikm, text.encode('Content-Encoding: nonce\0') as Bytes, 12);
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, schluessel, kette(text.encode(klartext), new Uint8Array([2]))));
  return kette(salz, new Uint8Array([0, 0, 16, 0, von.length]), von, inhalt);
}

export async function neuesPaar(): Promise<JsonWebKey> {
  const p = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', p.privateKey);
  return { kty, crv, x, y, d };
}
/** Öffentlicher Schlüssel in der Form, die pushManager.subscribe erwartet. */
export const oeffentlich = (jwk: JsonWebKey) => b64u(kette(new Uint8Array([4]), ausB64u(jwk.x!), ausB64u(jwk.y!)));

export async function ausweis(endpoint: string, jwk: JsonWebKey, absender: string, jetzt = Date.now()) {
  const teil = (o: unknown) => b64u(text.encode(JSON.stringify(o)));
  const satz = `${teil({ typ: 'JWT', alg: 'ES256' })}.${teil({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1000) + 12 * 3600, sub: absender })}`;
  const k = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const s = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, text.encode(satz));
  return `vapid t=${satz}.${b64u(s)}, k=${oeffentlich(jwk)}`;
}

export type Timer = { id: string; ende: string; text: string; weg: string; endpoint: string; p256dh: string; auth: string };
/** Liefert den Status des Push-Dienstes; 0, wenn er auch beim zweiten Versuch nicht erreichbar war. */
export async function sende(t: Timer, jwk: JsonWebKey, absender: string, netz: typeof fetch = fetch): Promise<number> {
  const body = await verschluessele(JSON.stringify({ id: t.id, text: t.text, weg: t.weg }), t);
  let status = 0;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await netz(t.endpoint, { method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(7000),
        headers: { Authorization: await ausweis(t.endpoint, jwk, absender), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '600', Urgency: 'high' } });
      status = r.status; await r.body?.cancel();
      if (status < 500 && status !== 429) return status;
    } catch { status = 0; }
  }
  return status;
}
