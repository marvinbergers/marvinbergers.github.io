// Zugriff auf Supabase: Tabellen und der private Fotospeicher „rezepte“.
import { SUPABASE_URL } from '../config.js';
import { base64, kachel } from '../lib/bild.js';
import { heute, plus } from '../lib/woche.js';

const BILDER = 'rezepte-bilder'; // Cache im Gerät, damit Fotos auch ohne Netz da sind
export class Konflikt extends Error {}
/** Fehler mit einer Meldung, die so angezeigt werden kann. */
export class Hinweis extends Error {}
export class KarteUnlesbar extends Error {}
export class NichtFreigeschaltet extends Error {}
const ok = ({ data, error }) => { if (error) throw error; return data; };

export function remoteApi(sb, nutzerId) {
  const fotos = () => sb.storage.from('rezepte');
  const weg = (pfad) => fotos().remove([pfad, kachel(pfad)]).catch(() => {}); // Reste stören nicht
  return {
    async laden() {
      const [darf, nutzer, rezepte, bewertungen, notizen, plan] = await Promise.all([
        sb.rpc('darf_rezepte'), sb.from('rezepte_nutzer').select('*'), sb.from('rezepte').select('*'),
        sb.from('rezept_bewertungen').select('*'), sb.from('rezept_notizen').select('*').order('erstellt_am'),
        sb.from('wochenplan').select('*').gte('datum', plus(heute(), -60))]);
      if (ok(darf) !== true) throw new NichtFreigeschaltet();
      return { ich: nutzerId, nutzer: ok(nutzer).map((n) => n.name), rezepte: ok(rezepte), bewertungen: ok(bewertungen), notizen: ok(notizen), plan: ok(plan) };
    },
    /**
     * felder: nur Inhalte. stand: geaendert_am beim Öffnen; hat inzwischen jemand gespeichert, gibt es einen Konflikt.
     * foto: { gross, klein }. karten: { karte_vorn, karte_hinten } als Blobs, nur beim Import.
     */
    async speichern(id, felder, stand, foto, karten = {}) {
      const satz = { ...felder }; const neue = [];
      const hoch = async (blob, klein) => {
        const pfad = `${crypto.randomUUID()}.jpg`;
        neue.push(pfad);
        ok(await fotos().upload(pfad, blob, { contentType: 'image/jpeg' }));
        if (klein) ok(await fotos().upload(kachel(pfad), klein, { contentType: 'image/jpeg' }));
        return pfad;
      };
      try {
        if (foto) satz.bild = await hoch(foto.gross, foto.klein);
        for (const [feld, blob] of Object.entries(karten)) if (blob) satz[feld] = await hoch(blob);
        if (!id) return ok(await sb.from('rezepte').insert(satz).select().single());
        const [neu] = ok(await sb.from('rezepte').update(satz).eq('id', id).eq('geaendert_am', stand).select());
        if (!neu) throw new Konflikt();
        return neu;
      } catch (e) { neue.forEach(weg); throw e; }
    },
    /** Kartenfotos (ein oder zwei Blobs) lesen lassen. */
    async karteLesen(blobs) {
      const { data, error } = await sb.functions.invoke('karte-lesen', { body: { bilder: await Promise.all(blobs.map(base64)) } });
      if (error?.context?.status === 422) throw new KarteUnlesbar();
      if (error) throw error;
      return data;
    },
    /** quelle: { url } oder { text } → { felder, hinweise, bild: { typ, daten } | null } */
    async linkLesen(quelle) {
      const { data, error } = await sb.functions.invoke('link-lesen', { body: quelle });
      if (error?.context?.status === 422) throw new Hinweis((await error.context.json().catch(() => null))?.fehler ?? 'Hier war kein Rezept zu finden.');
      if (error) throw error;
      return data;
    },
    /** Foto von der HelloFresh-Website in der gewünschten Breite. */
    async webFoto(url, breite) {
      const r = await fetch(url.replace('w_1600', `w_${breite}`));
      if (!r.ok) throw new Error(`Foto ${r.status}`);
      return r.blob();
    },
    /** Zutaten 24 Stunden für Bring freigeben; liefert die Adresse. Jeder Stand bekommt einen neuen Schlüssel, falls Bring Seiten zwischenspeichert. */
    async bringFreigabe(satz) {
      const schluessel = crypto.randomUUID();
      ok(await sb.from('bring_freigaben').insert({ ...satz, schluessel }));
      return `${SUPABASE_URL}/functions/v1/bring-seite?s=${schluessel}`;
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
    async einplanen(datum, rezept_id, portionen) { return ok(await sb.from('wochenplan').insert({ datum, rezept_id, portionen }).select().single()); },
    async planPortionen(id, portionen) { ok(await sb.from('wochenplan').update({ portionen }).eq('id', id)); },
    async planWeg(id) { ok(await sb.from('wochenplan').delete().eq('id', id)); },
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
