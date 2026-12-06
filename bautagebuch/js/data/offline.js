// Offline-Zwischenspeicher: zuletzt geladene Listen und Grundrisse liegen im Gerät,
// damit die App auch im Funkloch startet und Fotos an Stellen möglich sind.
const VERSION = 1;
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

async function openCache(name) {
  const open = indexedDB.open(name, VERSION);
  open.onupgradeneeded = () => { if (!open.result.objectStoreNames.contains('daten')) open.result.createObjectStore('daten'); };
  const db = await req(open);
  return {
    get: (k) => req(db.transaction('daten').objectStore('daten').get(k)),
    put: (k, v) => req(db.transaction('daten', 'readwrite').objectStore('daten').put(v, k)),
  };
}

export class NichtImSpeicher extends Error {
  constructor(was) { super(`NichtImSpeicher: ${was}`); this.name = 'NichtImSpeicher'; }
}
const nichtImSpeicher = (was) => async () => { throw new NichtImSpeicher(was); };

const objectUrl = (blob) => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : 'blob:zwischengespeichert');

export async function withOfflineCache(api, { name = 'bautagebuch-cache' } = {}) {
  const cache = await openCache(name);
  const ladeBlob = api.fetchBlob ?? (async (key) => { const r = await fetch(await api.url(key)); if (!r.ok) throw new Error(r.status); return r.blob(); });
  const planUrls = new Map();
  const listKey = (table, filter) => `list|${table}|${JSON.stringify(filter)}`;
  async function gespeicherterPlan(key) {
    if (planUrls.has(key)) return planUrls.get(key);
    const blob = await cache.get(`blob|${key}`).catch(() => undefined);
    if (!blob) throw new NichtImSpeicher(key);
    const u = objectUrl(blob); planUrls.set(key, u); return u;
  }
  // Reine Speicher-Sicht: für die erste Anzeige, bevor das Netz antwortet. Alles, was nicht im Gerät liegt, wirft.
  const speicherSicht = {
    ...Object.fromEntries(Object.keys(api).filter((k) => typeof api[k] === 'function').map((k) => [k, nichtImSpeicher(k)])),
    me: api.me, queue: api.queue,
    async list(table, filter = {}) {
      const rows = await cache.get(listKey(table, filter)).catch(() => undefined);
      if (!rows) throw new NichtImSpeicher(table);
      return rows;
    },
    async url(key) {
      if (!key?.startsWith('plaene/')) throw new NichtImSpeicher(key);
      return gespeicherterPlan(key);
    },
  };
  const aussen = {
    ...api,
    gespeichert: () => speicherSicht,
    async list(table, filter = {}) {
      const k = listKey(table, filter);
      try {
        const rows = await api.list(table, filter);
        cache.put(k, rows).catch(() => {});
        return rows;
      } catch (e) {
        const alt = await cache.get(k).catch(() => undefined);
        if (alt) return alt;
        throw e;
      }
    },
    async urls(keys) {
      const plaene = keys.filter((k) => k.startsWith('plaene/'));
      const rest = keys.filter((k) => !k.startsWith('plaene/'));
      const [a, b] = await Promise.all([
        Promise.all(plaene.map(async (k) => [k, await aussen.url(k)])).then(Object.fromEntries),
        rest.length === 0 ? {} : api.urls ? api.urls(rest) : Promise.all(rest.map(async (k) => [k, await api.url(k)])).then(Object.fromEntries),
      ]);
      return { ...a, ...b };
    },
    async url(key) {
      if (!key?.startsWith('plaene/')) return api.url(key);
      if (planUrls.has(key)) return planUrls.get(key);
      // Gespeicherter Plan zuerst: kein Warten auf Signieren und Download beim Start. Aufgefrischt wird im Hintergrund,
      // die neue Fassung erscheint beim nächsten Start (neu hochgeladene Pläne bekommen ohnehin einen neuen Schlüssel).
      const gespeichert = await cache.get(`blob|${key}`).catch(() => undefined);
      if (gespeichert) {
        ladeBlob(key).then((b) => cache.put(`blob|${key}`, b)).catch(() => {});
        const u = objectUrl(gespeichert); planUrls.set(key, u); return u;
      }
      let blob;
      try { blob = await ladeBlob(key); cache.put(`blob|${key}`, blob).catch(() => {}); }
      catch (e) { blob = await cache.get(`blob|${key}`).catch(() => undefined); if (!blob) throw e; }
      const u = objectUrl(blob); planUrls.set(key, u); return u;
    },
  };
  return aussen;
}
