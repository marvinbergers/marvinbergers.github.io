import { describe, it, expect, vi } from 'vitest';
import { createLazyApi } from '../../bautagebuch/js/data/lazy.js';

const offen = () => { let auf; const p = new Promise((r) => { auf = r; }); return { p, auf }; };

describe('API vor fertigem Supabase-Client', () => {
  it('me/queue sofort verfügbar', () => {
    const me = { id: 'u1' }; const queue = {};
    const api = createLazyApi(new Promise(() => {}), { me, queue });
    expect(api.me).toBe(me);
    expect(api.queue).toBe(queue);
  });
  it('Aufrufe vor fertigem Remote warten und liefern dann', async () => {
    const o = offen();
    const api = createLazyApi(o.p, { me: {}, queue: {} });
    const liste = api.list('etagen', { a: 1 });
    const urls = api.urls(['k']);
    const remote = { list: vi.fn(async () => [{ id: 'e1' }]), urls: vi.fn(async (ks) => ({ [ks[0]]: 'u' })), syncNow: vi.fn(async () => {}) };
    o.auf(remote);
    expect(await liste).toEqual([{ id: 'e1' }]);
    expect(remote.list).toHaveBeenCalledWith('etagen', { a: 1 });
    expect(await urls).toEqual({ k: 'u' });
    await api.syncNow();
    expect(remote.syncNow).toHaveBeenCalled();
  });
  it('alle Datenfunktionen werden durchgereicht', () => {
    const api = createLazyApi(new Promise(() => {}), { me: {}, queue: {} });
    for (const f of ['list', 'listDeleted', 'insert', 'update', 'upsert', 'softDelete', 'restore', 'history', 'url', 'urls', 'put', 'spartipps', 'belegLesen', 'syncNow']) {
      expect(typeof api[f], f).toBe('function');
    }
  });
});
