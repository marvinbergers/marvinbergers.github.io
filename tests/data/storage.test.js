import { describe, it, expect, vi } from 'vitest';
import { signedUrls, upload } from '../../bautagebuch/js/data/storage.js';

const sign = () => vi.fn(async (ops) => ops.map((o) => `https://r2/${o.key}?sig`));
const schluessel = (n, praefix = 'fotos/') => Array.from({ length: n }, (_, i) => `${praefix}${Math.random()}-${i}.jpg`);

describe('Foto-Adressen gesammelt signieren', () => {
  it('30 Schlüssel → ein sign-Aufruf mit 30 GET-Ops', async () => {
    const s = sign(); const keys = schluessel(30);
    const urls = await signedUrls(s, keys);
    expect(s).toHaveBeenCalledTimes(1);
    expect(s.mock.calls[0][0]).toHaveLength(30);
    expect(s.mock.calls[0][0].every((o) => o.method === 'GET')).toBe(true);
    expect(urls[keys[7]]).toBe(`https://r2/${keys[7]}?sig`);
  });
  it('120 Schlüssel → 3 Aufrufe (50/50/20)', async () => {
    const s = sign();
    await signedUrls(s, schluessel(120));
    expect(s.mock.calls.map((c) => c[0].length)).toEqual([50, 50, 20]);
  });
  it('zwischengespeicherte Schlüssel werden nicht erneut signiert', async () => {
    const s = sign(); const keys = schluessel(3); const jetzt = 1_000_000;
    await signedUrls(s, keys, jetzt);
    const urls = await signedUrls(s, [...keys, 'fotos/neu-x.jpg'], jetzt + 1000);
    expect(s).toHaveBeenCalledTimes(2);
    expect(s.mock.calls[1][0].map((o) => o.key)).toEqual(['fotos/neu-x.jpg']);
    expect(Object.keys(urls)).toHaveLength(4);
  });
  it('nach 4 Minuten wird neu signiert', async () => {
    const s = sign(); const keys = schluessel(2); const jetzt = 2_000_000;
    await signedUrls(s, keys, jetzt);
    await signedUrls(s, keys, jetzt + 240_001);
    expect(s).toHaveBeenCalledTimes(2);
    expect(s.mock.calls[1][0]).toHaveLength(2);
  });
  it('alles im Zwischenspeicher → kein Aufruf', async () => {
    const s = sign(); const keys = schluessel(2); const jetzt = 3_000_000;
    await signedUrls(s, keys, jetzt);
    await signedUrls(s, keys, jetzt + 10);
    expect(s).toHaveBeenCalledTimes(1);
  });
});

describe('upload', () => {
  it('nennt Status und R2-Fehlercode', async () => {
    const alt = globalThis.fetch;
    globalThis.fetch = async () => new Response('<?xml version="1.0"?><Error><Code>SignatureDoesNotMatch</Code></Error>', { status: 403 });
    try {
      await expect(upload('https://r2/x', new Blob(['b']), 'image/jpeg')).rejects.toThrow('Upload fehlgeschlagen (403 SignatureDoesNotMatch)');
    } finally { globalThis.fetch = alt; }
  });
});
