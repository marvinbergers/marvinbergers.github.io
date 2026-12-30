import { describe, it, expect, vi } from 'vitest';
import { neuerStore } from '../../rezepte/js/data/store.js';
import { demoApi } from '../../rezepte/js/data/demo.js';
import { remoteApi, Konflikt, NichtFreigeschaltet } from '../../rezepte/js/data/remote.js';

const ablage = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

describe('Store', () => {
  it('lädt, speichert, meldet Konflikt, Papierkorb hin und zurück', async () => {
    const s = neuerStore(demoApi(), ablage());
    await s.laden();
    const r = s.rezept('demo-1');
    await s.speichern(r.id, { titel: 'Neu' }, r.geaendert_am);
    expect(s.rezept('demo-1').titel).toBe('Neu');
    await expect(s.speichern(r.id, { titel: 'Zu spät' }, r.geaendert_am)).rejects.toThrow(Konflikt);
    await s.papierkorb('demo-1', true);
    expect(s.rezept('demo-1')).toBeUndefined();
    expect(s.geloeschte()).toHaveLength(1);
    await s.papierkorb('demo-1', false);
    expect(s.rezept('demo-1')).toBeTruthy();
  });
  it('Bewertung sofort sichtbar, bei Fehler zurück', async () => {
    const api = demoApi(); const s = neuerStore(api, ablage()); await s.laden();
    await s.bewerten('demo-2', { sterne: 4 });
    expect(s.meine('demo-2')).toMatchObject({ sterne: 4, favorit: false });
    api.bewerten = async () => { throw new Error('Netz'); };
    const p = s.bewerten('demo-2', { sterne: 1 });
    expect(s.meine('demo-2').sterne).toBe(1);
    await expect(p).rejects.toThrow();
    expect(s.meine('demo-2').sterne).toBe(4);
  });
  it('gespeicherter Stand gilt nur für denselben Nutzer; ohne Netz bleibt er stehen', async () => {
    const a = ablage(); const api = demoApi();
    await neuerStore(api, a).laden();
    const s = neuerStore({ ...api, laden: async () => { throw new Error('offline'); } }, a);
    s.ausGeraet('jemand'); expect(s.geladen).toBe(false);
    s.ausGeraet('demo-ich'); await s.laden();
    expect(s.aktive()).toHaveLength(6);
    expect(s.fehler).toBeTruthy();
  });
  it('Änderung während des Ladens geht nicht verloren', async () => {
    const api = demoApi(); const s = neuerStore(api, ablage()); await s.laden();
    const echt = api.laden; let los; let n = 0;
    api.laden = async () => { const d = await echt(); if (n++ === 0) await new Promise((r) => { los = r; }); return d; };
    const p = s.laden(); await vi.waitFor(() => expect(los).toBeTruthy());
    await s.notiz('demo-1', 'neu'); los(); await p;
    expect(s.daten.notizen.some((x) => x.text === 'neu')).toBe(true);
  });
});

describe('Supabase-Zugriff', () => {
  const kette = (data) => { const k = { data, error: null }; for (const m of ['select', 'update', 'insert', 'eq', 'gte', 'order', 'single', 'upsert']) k[m] = vi.fn(() => k); return k; };
  it('nicht freigeschaltet', async () => {
    const sb = { rpc: async () => ({ data: false }), from: () => kette([]) };
    await expect(remoteApi(sb, 'u').laden()).rejects.toThrow(NichtFreigeschaltet);
  });
  it('Konflikt: hochgeladenes Foto wird wieder entfernt', async () => {
    const speicher = { upload: vi.fn(async () => ({ data: {} })), remove: vi.fn(async () => ({})) };
    const k = kette([]);
    const sb = { from: () => k, storage: { from: () => speicher } };
    await expect(remoteApi(sb, 'u').speichern('id', { titel: 'x' }, 'alt', { gross: 1, klein: 2 })).rejects.toThrow(Konflikt);
    expect(k.eq).toHaveBeenCalledWith('geaendert_am', 'alt');
    expect(speicher.upload).toHaveBeenCalledTimes(2);
    expect(speicher.remove).toHaveBeenCalledTimes(1);
  });
});
