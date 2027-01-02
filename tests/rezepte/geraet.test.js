import { describe, it, expect, vi } from 'vitest';
import { neuerVorrat } from '../../rezepte/js/data/vorrat.js';
import { neueKlingel } from '../../rezepte/js/data/klingel.js';

const ablage = (o = {}) => { const m = new Map(Object.entries(o)); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const bis = (f) => vi.waitFor(f);

describe('Fotos auf dem Gerät', () => {
  const r = (n, o = {}) => ({ id: `${n}`, bild: `${n}.jpg`, geloescht_am: null, ...o });
  function welt(rezepte, da = []) {
    const hoerer = new Set(); const cache = new Set(da);
    const store = { daten: { rezepte }, geladen: true, fehler: null, abonniere: (f) => { hoerer.add(f); return () => hoerer.delete(f); }, neu(x) { this.daten = { rezepte: x }; hoerer.forEach((f) => f()); } };
    const api = { bilderDa: async () => new Set(cache), bilderWeg: vi.fn(async (p) => p.forEach((x) => cache.delete(x))), bild: vi.fn(async (p) => { cache.add(p); }) };
    return { store, api, cache };
  }
  it('lädt erst nach dem Knopf, danach neue von selbst; räumt ersetzte Fotos weg', async () => {
    const { store, api, cache } = welt([r(1), r(2), r(3, { geloescht_am: 'x' }), r(4, { bild: null })], ['1.jpg', '1-k.jpg', 'alt.jpg']);
    const v = neuerVorrat(store, api, ablage());
    await bis(() => expect(v.stand).toMatchObject({ an: false, fertig: 1, gesamt: 2, laeuft: false }));
    expect(api.bild).not.toHaveBeenCalled(); expect(cache.has('alt.jpg')).toBe(false);
    await v.lade();
    expect(v.stand).toMatchObject({ fertig: 2, laeuft: false }); expect(api.bild).toHaveBeenCalledTimes(2);
    store.neu([r(1), r(2), r(5)]);
    await bis(() => expect(v.stand).toMatchObject({ fertig: 3, gesamt: 3 }));
  });
  it('bricht ohne Netz ab und macht später weiter; fehlende Dateien halten nicht auf', async () => {
    const { store, api } = welt([r(1), r(2)]); const gut = api.bild;
    api.bild = vi.fn(async () => { throw new TypeError('Failed to fetch'); });
    const v = neuerVorrat(store, api, ablage({ 'rezepte-vorrat': '1' }));
    await bis(() => expect(v.stand).toMatchObject({ gestoert: true, fertig: 0, laeuft: false }));
    api.bild = async (p) => { if (p === '2-k.jpg') throw { statusCode: '404' }; return gut(p); };
    store.neu([...store.daten.rezepte]);
    await bis(() => expect(v.stand).toMatchObject({ gestoert: false, fertig: 2, laeuft: false }));
  });
});

describe('Timer-Nachricht', () => {
  const ID = '11111111-1111-4111-8111-111111111111';
  function welt({ recht = 'default', an } = {}) {
    let liste = []; const hoerer = new Set(); let sub = an ? 1 : null;
    const abo = { endpoint: 'https://web.push.apple.com/x', getKey: (k) => new Uint8Array(k === 'auth' ? 16 : 65).buffer, unsubscribe: vi.fn(async () => { sub = null; }) };
    const pm = { getSubscription: async () => sub && abo, subscribe: vi.fn(async () => { sub = 1; return abo; }) };
    const zu = vi.fn(); const Notification = { permission: recht, requestPermission: async () => { Notification.permission = recht === 'default' ? 'granted' : recht; return Notification.permission; } };
    const umgebung = { PushManager: 1, Notification, navigator: { serviceWorker: { ready: Promise.resolve({ pushManager: pm, getNotifications: async () => [{ close: zu }] }) } } };
    const timer = { get liste() { return liste; }, abonniere: (f) => { hoerer.add(f); return () => hoerer.delete(f); }, setze(l) { liste = l; hoerer.forEach((f) => f()); } };
    const api = { timerStellen: vi.fn(async () => {}), timerWeg: vi.fn(async () => {}), pushSchluessel: vi.fn(async () => 'k') };
    return { api, timer, pm, abo, zu, k: neueKlingel(api, { timer, umgebung, ablage: ablage(an ? { 'rezepte-klingel': '1' } : {}) }) };
  }
  const t = (o = {}) => ({ id: ID, name: 'Schritt 2, 8 Min.', titel: 'Curry', weg: '#/kochen/a:2/2', ende: Date.now() + 480_000, ...o });
  it('meldet den laufenden Timer beim Einschalten an und nur einmal', async () => {
    const w = welt(); w.timer.setze([t()]); expect(w.k.stand).toBe('aus'); expect(w.api.timerStellen).not.toHaveBeenCalled();
    expect(await w.k.einschalten()).toBe(true); expect(w.k.stand).toBe('an');
    await bis(() => expect(w.api.timerStellen).toHaveBeenCalledTimes(1));
    const s = w.api.timerStellen.mock.calls[0][0];
    expect(s).toMatchObject({ id: ID, text: 'Curry: Schritt 2, 8 Min.', endpoint: 'https://web.push.apple.com/x' }); expect(s.sekunden).toBeGreaterThan(478);
    expect([s.p256dh.length, s.auth.length]).toEqual([87, 22]);
    w.timer.setze([t()]); await new Promise((r) => setTimeout(r, 5)); expect(w.api.timerStellen).toHaveBeenCalledTimes(1);
    w.timer.setze([]); await bis(() => expect(w.api.timerWeg).toHaveBeenCalledWith([ID])); await bis(() => expect(w.zu).toHaveBeenCalled());
  });
  it('abgelehnte Erlaubnis, Ausschalten, Browser ohne Push', async () => {
    const w = welt({ recht: 'denied' }); expect(w.k.stand).toBe('verboten'); expect(await w.k.einschalten()).toBe(false); expect(w.pm.subscribe).not.toHaveBeenCalled();
    const b = welt({ recht: 'granted', an: true }); expect(b.k.stand).toBe('an'); b.timer.setze([t()]); await bis(() => expect(b.api.timerStellen).toHaveBeenCalled());
    await b.k.ausschalten(); expect(b.k.stand).toBe('aus'); expect(b.abo.unsubscribe).toHaveBeenCalled(); expect(b.api.timerWeg).toHaveBeenCalledWith([ID]);
    expect(neueKlingel({}, { umgebung: {}, ablage: ablage() }).stand).toBe('fehlt');
  });
});
