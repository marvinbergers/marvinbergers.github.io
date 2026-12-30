// Zugriff auf Supabase: Tabellen und der private Fotospeicher „rezepte“.
import { kachel } from '../lib/bild.js';

const BILDER = 'rezepte-bilder'; // Cache im Gerät, damit Fotos auch ohne Netz da sind
export class Konflikt extends Error {}
export class NichtFreigeschaltet extends Error {}
const ok = ({ data, error }) => { if (error) throw error; return data; };

export function remoteApi(sb, nutzerId) {
  const fotos = () => sb.storage.from('rezepte');
  const weg = (pfad) => fotos().remove([pfad, kachel(pfad)]).catch(() => {}); // Reste stören nicht
  return {
    async laden() {
      const [darf, nutzer, rezepte, bewertungen, notizen] = await Promise.all([
        sb.rpc('darf_rezepte'), sb.from('rezepte_nutzer').select('*'), sb.from('rezepte').select('*'),
        sb.from('rezept_bewertungen').select('*'), sb.from('rezept_notizen').select('*').order('erstellt_am')]);
      if (ok(darf) !== true) throw new NichtFreigeschaltet();
      return { ich: nutzerId, nutzer: ok(nutzer).map((n) => n.name), rezepte: ok(rezepte), bewertungen: ok(bewertungen), notizen: ok(notizen) };
    },
    /** felder: nur Inhalte. stand: geaendert_am beim Öffnen; hat inzwischen jemand gespeichert, gibt es einen Konflikt. */
    async speichern(id, felder, stand, foto) {
      let bild;
      if (foto) {
        bild = `${crypto.randomUUID()}.jpg`;
        for (const [pfad, blob] of [[bild, foto.gross], [kachel(bild), foto.klein]]) ok(await fotos().upload(pfad, blob, { contentType: 'image/jpeg' }));
      }
      const satz = bild ? { ...felder, bild } : felder;
      try {
        if (!id) return ok(await sb.from('rezepte').insert(satz).select().single());
        const [neu] = ok(await sb.from('rezepte').update(satz).eq('id', id).eq('geaendert_am', stand).select());
        if (!neu) throw new Konflikt();
        return neu;
      } catch (e) { if (bild) weg(bild); throw e; }
    },
    bildWeg: weg,
    async papierkorb(id, hinein) {
      return ok(await sb.from('rezepte').update({ geloescht_am: hinein ? new Date().toISOString() : null }).eq('id', id).select().single());
    },
    async bewerten(rezept_id, { favorit, sterne }) {
      return ok(await sb.from('rezept_bewertungen').upsert({ rezept_id, nutzer_id: nutzerId, favorit, sterne }).select().single());
    },
    async notiz(rezept_id, text) { return ok(await sb.from('rezept_notizen').insert({ rezept_id, text }).select().single()); },
    async notizWeg(id) { ok(await sb.from('rezept_notizen').delete().eq('id', id)); },
    async bild(pfad) {
      const c = await globalThis.caches?.open(BILDER).catch(() => null);
      const url = `/rezepte/bild/${pfad}`;
      const da = await c?.match(url);
      if (da) return da.blob();
      const blob = ok(await fotos().download(pfad));
      await c?.put(url, new Response(blob)).catch(() => {});
      return blob;
    },
    async vergessen() { await globalThis.caches?.delete(BILDER); },
  };
}
