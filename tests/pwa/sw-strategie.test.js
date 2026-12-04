import { describe, it, expect, vi } from 'vitest';
await import('../../bautagebuch/js/lib/sw-strategie.js');
const { antworte } = globalThis.btCache;

function fakeCache(inhalt = {}) {
  const daten = new Map(Object.entries(inhalt));
  return {
    daten,
    match: vi.fn(async (req) => daten.get(new URL(req.url).pathname)?.clone()),
    put: vi.fn(async (req, res) => { daten.set(new URL(req.url).pathname, res); }),
  };
}
const req = (pfad, mode = 'cors') => { const r = new Request(`https://x${pfad}`); Object.defineProperty(r, 'mode', { value: mode }); return r; };
const hintergrund = () => { const liste = []; return { liste, imHintergrund: (p) => liste.push(p), fertig: () => Promise.all(liste) }; };

describe('Service Worker: Speicher zuerst', () => {
  it('im Cache → Cache-Antwort sofort, Netz läuft trotzdem und aktualisiert den Cache', async () => {
    const cache = fakeCache({ '/a.js': new Response('alt') });
    const netz = vi.fn(async () => new Response('neu'));
    const h = hintergrund();
    const res = await antworte(req('/a.js'), { cache, netz, imHintergrund: h.imHintergrund });
    expect(await res.text()).toBe('alt');
    await h.fertig();
    expect(netz).toHaveBeenCalledTimes(1);
    expect(await cache.daten.get('/a.js').clone().text()).toBe('neu');
  });

  it('nicht im Cache → Netz-Antwort, in den Cache gelegt', async () => {
    const cache = fakeCache();
    const h = hintergrund();
    const res = await antworte(req('/b.js'), { cache, netz: async () => new Response('netz'), imHintergrund: h.imHintergrund });
    expect(await res.text()).toBe('netz');
    await h.fertig();
    expect(cache.put).toHaveBeenCalledTimes(1);
  });

  it('nicht im Cache, Netz-Antwort nicht ok → nicht in den Cache', async () => {
    const cache = fakeCache();
    const h = hintergrund();
    const res = await antworte(req('/c.js'), { cache, netz: async () => new Response('x', { status: 404 }), imHintergrund: h.imHintergrund });
    expect(res.status).toBe(404);
    await h.fertig();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('Netzfehler im Hintergrund bei Cache-Treffer → kein Fehler nach außen', async () => {
    const cache = fakeCache({ '/a.js': new Response('alt') });
    const h = hintergrund();
    const res = await antworte(req('/a.js'), { cache, netz: async () => { throw new TypeError('Failed to fetch'); }, imHintergrund: h.imHintergrund });
    expect(await res.text()).toBe('alt');
    await expect(h.fertig()).resolves.toBeDefined();
  });

  it('navigate ohne Cache-Treffer und ohne Netz → index.html aus dem Cache', async () => {
    const cache = fakeCache({ '/bautagebuch/index.html': new Response('hülle') });
    cache.match = vi.fn(async (r) => (typeof r === 'string' ? cache.daten.get('/bautagebuch/index.html')?.clone() : undefined));
    const res = await antworte(req('/bautagebuch/', 'navigate'), { cache, netz: async () => { throw new TypeError('Failed to fetch'); }, imHintergrund: () => {} });
    expect(await res.text()).toBe('hülle');
  });

  it('Modul ohne Cache und ohne Netz → Fehler wird durchgereicht, nie index.html', async () => {
    const cache = fakeCache({ '/bautagebuch/index.html': new Response('hülle') });
    await expect(antworte(req('/bautagebuch/js/x.js'), { cache, netz: async () => { throw new TypeError('Failed to fetch'); }, imHintergrund: () => {} }))
      .rejects.toThrow('Failed to fetch');
  });
});
