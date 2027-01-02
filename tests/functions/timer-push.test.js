import { describe, it, expect, vi } from 'vitest';
import { ausB64u, ausweis, b64u, neuesPaar, oeffentlich, sende, verschluessele } from '../../supabase/functions/timer-push/logic.ts';

// Beispiel aus RFC 8291, Abschnitt 5 und Anhang A
const GERAET = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const AS = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';

describe('timer-push', () => {
  it('verschlüsselt genau wie das Beispiel im Standard', async () => {
    const roh = ausB64u(AS); const P = { name: 'ECDH', namedCurve: 'P-256' };
    const jwk = { kty: 'EC', crv: 'P-256', x: b64u(roh.slice(1, 33)), y: b64u(roh.slice(33)) };
    const paar = { publicKey: await crypto.subtle.importKey('raw', roh, P, true, []),
      privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, P, false, ['deriveBits']) };
    expect(b64u(await verschluessele('When I grow up, I want to be a watermelon', GERAET, paar, ausB64u('DGv6ra1nlYgDCS1FRnbzlw')))).toBe(
      'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('Ausweis ist gültig unterschrieben und gilt nur für den Push-Dienst', async () => {
    const jwk = await neuesPaar();
    const [, t, k] = (await ausweis('https://web.push.apple.com/abc', jwk, 'https://example.org/', 1_000_000)).match(/^vapid t=(.+), k=(.+)$/);
    expect(k).toBe(oeffentlich(jwk)); expect(k).toHaveLength(87);
    const [a, b, s] = t.split('.');
    expect(JSON.parse(new TextDecoder().decode(ausB64u(b)))).toEqual({ aud: 'https://web.push.apple.com', exp: 1000 + 43200, sub: 'https://example.org/' });
    const pub = await crypto.subtle.importKey('raw', ausB64u(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, ausB64u(s), new TextEncoder().encode(`${a}.${b}`))).toBe(true);
  });
  it('versucht es bei einer Störung genau noch einmal', async () => {
    const jwk = await neuesPaar(); const t = { ...GERAET, id: '1', text: 'x', weg: '#/', endpoint: 'https://web.push.apple.com/a' };
    const netz = vi.fn().mockResolvedValueOnce(new Response('', { status: 503 })).mockResolvedValueOnce(new Response('', { status: 201 }));
    expect(await sende(t, jwk, 'https://example.org/', netz)).toBe(201);
    const weg = vi.fn(async () => new Response('', { status: 410 }));
    expect(await sende(t, jwk, 'https://example.org/', weg)).toBe(410); expect(weg).toHaveBeenCalledTimes(1);
    const tot = vi.fn(async () => { throw new TypeError(); });
    expect(await sende(t, jwk, 'https://example.org/', tot)).toBe(0); expect(tot).toHaveBeenCalledTimes(2);
  });
});
