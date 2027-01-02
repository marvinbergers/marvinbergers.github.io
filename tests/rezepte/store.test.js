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
  const ruhe = () => new Promise((r) => setTimeout(r, 5));
  it('Bewertung sofort sichtbar; lehnt der Server ab, kommt der alte Stand zurück', async () => {
    const api = demoApi(); const s = neuerStore(api, ablage()); await s.laden();
    s.bewerten('demo-2', { sterne: 4 }); await ruhe();
    expect(s.meine('demo-2')).toMatchObject({ sterne: 4, favorit: false });
    api.aendere = async () => { throw Object.assign(new Error(), { code: '42501' }); };
    const nein = vi.fn(); s.beiAblehnung(nein);
    s.bewerten('demo-2', { sterne: 1 });
    expect(s.meine('demo-2').sterne).toBe(1);
    await vi.waitFor(() => expect(nein).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(s.meine('demo-2').sterne).toBe(4));
    expect(s.offen).toBe(0);
  });
  it('ohne Netz gemerkt, übersteht den Neustart und wird der Reihe nach übertragen', async () => {
    const a = ablage(); const api = demoApi(); const echt = api.aendere;
    const s = neuerStore(api, a); await s.laden();
    api.aendere = async () => { throw new TypeError('Failed to fetch'); };
    const p = s.einplanen('2027-01-05', 'demo-4', 2); s.planPortionen(p.id, 3); s.planPortionen(p.id, 4);
    s.notiz('demo-1', 'Mehr Salz'); s.bewerten('demo-1', { sterne: 3 });
    const kurz = s.einplanen('2027-01-06', 'demo-5', 2); s.planWeg(kurz.id);
    await ruhe();
    expect(s.offen).toBe(4); // geplant, Portionen, Notiz, Sterne
    const zwei = neuerStore(api, a); zwei.ausGeraet('demo-ich');
    expect(zwei.plan('2027-01-05')[0].portionen).toBe(4); expect(zwei.plan('2027-01-06')).toEqual([]);
    const arten = []; api.aendere = async (op) => { arten.push(op.art); return echt(op); };
    await zwei.laden(); await vi.waitFor(() => expect(zwei.offen).toBe(0));
    expect(arten).toEqual(['planen', 'portionen', 'notiz', 'bewerten']);
    const d = await api.laden();
    expect(d.plan.find((x) => x.id === p.id).portionen).toBe(4);
    expect(d.notizen.filter((n) => n.text === 'Mehr Salz')).toHaveLength(1);
    expect(a.getItem('rezepte-offen')).toBe(null);
  });
  it('offene Änderungen gelten nur für dieselbe Person und gehen beim Abmelden weg', async () => {
    const a = ablage(); const api = demoApi(); const s = neuerStore(api, a); await s.laden();
    api.aendere = async () => { throw new TypeError(); };
    s.notiz('demo-1', 'x'); await ruhe();
    const fremd = neuerStore(api, a); fremd.ausGeraet('jemand'); expect(fremd.offen).toBe(0);
    await s.vergessen(); expect(a.getItem('rezepte-offen')).toBe(null);
  });
  it('Live-Meldungen vom anderen Gerät erscheinen sofort, ein fremder Stand überdeckt keine offene Änderung', async () => {
    const api = demoApi(); let sag; let verbunden; api.lausche = (f, v) => { sag = f; verbunden = v; return () => {}; };
    const s = neuerStore(api, ablage()); await s.laden(); s.lausche();
    const neu = { id: 'x1', datum: '2027-01-07', rezept_id: 'demo-2', portionen: 2, erstellt_am: '2027-01-02' };
    sag({ tabelle: 'wochenplan', art: 'INSERT', neu }); sag({ tabelle: 'wochenplan', art: 'INSERT', neu });
    expect(s.plan('2027-01-07')).toHaveLength(1);
    api.aendere = async () => { throw new TypeError(); };
    s.planPortionen('x1', 5); sag({ tabelle: 'wochenplan', art: 'UPDATE', neu: { ...neu, portionen: 3 } });
    expect(s.plan('2027-01-07')[0].portionen).toBe(5);
    sag({ tabelle: 'wochenplan', art: 'DELETE', alt: { id: 'x1' } });
    expect(s.plan('2027-01-07')).toEqual([]);
    const laden = vi.spyOn(api, 'laden');
    sag({ tabelle: 'rezepte', art: 'UPDATE', neu: { id: 'demo-1', geaendert_am: 'neuer' } });
    await vi.waitFor(() => expect(laden).toHaveBeenCalledTimes(1));
    verbunden(); await vi.waitFor(() => expect(laden).toHaveBeenCalledTimes(2));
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
    s.notiz('demo-1', 'neu'); await ruhe(); los(); await p;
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
