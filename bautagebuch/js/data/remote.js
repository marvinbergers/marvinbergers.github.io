// Datenschicht gegen Supabase (Daten) und R2 (Dateien).
import { makeSign, upload, signedUrl, signedUrls } from './storage.js';
import { startSync } from './sync.js';
import { wandFuerSync } from './actions.js';

const TAG_MS = 86_400_000;
// Tabellen ohne Papierkorb haben keine *_aktiv-Sicht.
const OHNE_PAPIERKORB = new Set(['einstellungen', 'aenderungen', 'erlaubte_nutzer', 'kosten_einstellungen', 'kosten_spartipps']);
const pruefe = ({ data, error }) => { if (error) throw error; return data; };
const SEITE = 1000;

export function createRemoteApi({ client, queue, me, onQueueChange = () => {} }) {
  const sign = makeSign(client);
  const api = {
    me, queue,
    async list(table, filter = {}) {
      // Supabase liefert höchstens 1000 Zeilen je Abfrage – daher seitenweise laden.
      const rows = [];
      for (let von = 0; ; von += SEITE) {
        let q = client.from(OHNE_PAPIERKORB.has(table) ? table : `${table}_aktiv`).select('*');
        for (const [k, v] of Object.entries(filter)) q = v === null ? q.is(k, null) : q.eq(k, v);
        const seite = pruefe(await q.range(von, von + SEITE - 1));
        rows.push(...seite);
        if (seite.length < SEITE) return rows;
      }
    },
    async listDeleted(table) {
      const grenze = new Date(Date.now() - 90 * TAG_MS).toISOString();
      return pruefe(await client.from(table).select('*').not('geloescht_am', 'is', null).gte('geloescht_am', grenze));
    },
    async insert(table, row) { return pruefe(await client.from(table).insert(row).select().single()); },
    async update(table, id, patch) { return pruefe(await client.from(table).update(patch).eq('id', id).select().single()); },
    async upsert(table, row, key) { return pruefe(await client.from(table).upsert(row, { onConflict: key }).select().single()); },
    async softDelete(table, id) { await api.update(table, id, { geloescht_am: new Date().toISOString() }); },
    async restore(table, id) { await api.update(table, id, { geloescht_am: null }); },
    async history(id) {
      return pruefe(await client.from('aenderungen').select('*').eq('datensatz_id', id).order('am', { ascending: false }));
    },
    url: (key) => signedUrl(sign, key),
    urls: (keys) => signedUrls(sign, keys),
    async put(key, blob, type) { const [u] = await sign([{ method: 'PUT', key, contentType: type }]); await upload(u, blob, type); },
    // Spartipps erstellt die Edge Function „spartipps“ (Claude API); das Ergebnis liegt danach in kosten_spartipps.
    spartipps: (anfrage) => funktion('spartipps', anfrage),
    // Beleg-Erkennung: Edge Function „beleg-lesen“ liest Foto/PDF aus, speichert nichts. Ergebnis { felder }.
    belegLesen: (anfrage) => funktion('beleg-lesen', anfrage),
    // OneDrive-Abgleich: Stand für die Hinweise, Hinweis abhaken, Abgleich nach dem Speichern anstoßen.
    onedriveStand: async () => pruefe(await client.rpc('onedrive_stand')),
    onedriveErledigt: async (id) => pruefe(await client.rpc('onedrive_erledigt', { p_id: id })),
    onedriveAbgleich: () => funktion('onedrive-abgleich', {}),
    syncNow: null,
  };
  async function funktion(name, body) {
    const { data, error } = await client.functions.invoke(name, { body });
    if (error) {
      const text = await error.context?.json?.().catch(() => null);
      throw new Error(text?.fehler ?? error.message);
    }
    return data;
  }
  client.rpc('verknuepfe_mich').then(() => {}, () => {}); // eigene Person mit dem Login verknüpfen
  api.syncNow = startSync({ queue, sign, upload, insertFoto: (d) => api.insert('fotos', d), updateFoto: (id, p) => api.update('fotos', id, p),
        ensureWand: (w) => wandFuerSync(api, w) }, { onChange: onQueueChange });
  return api;
}
