// Zugriff auf Supabase: Tabellen und der private Fotospeicher „rezepte“.
import { SUPABASE_URL } from '../config.js';
import { base64, kachel } from '../lib/bild.js';
import { heute, plus } from '../lib/woche.js';

const BILDER = 'rezepte-bilder'; // Cache im Gerät, damit Fotos auch ohne Netz da sind
const ORT = '/rezepte/bild/';
export class Konflikt extends Error {}
/** Fehler mit einer Meldung, die so angezeigt werden kann. */
export class Hinweis extends Error {}
export class KarteUnlesbar extends Error {}
export class NichtFreigeschaltet extends Error {}
const ok = ({ data, error }) => { if (error) throw error; return data; };

export function remoteApi(sb, nutzerId, email) {
  let vergessen = false;
  const fotos = () => sb.storage.from('rezepte');
  const weg = (pfad) => fotos().remove([pfad, kachel(pfad)]).catch(() => {}); // Reste stören nicht
  return {
    async laden() {
      const [darf, nutzer, rezepte, bewertungen, notizen, plan] = await Promise.all([
        sb.rpc('darf_rezepte'), sb.from('rezepte_nutzer').select('*'), sb.from('rezepte').select('*'),
        sb.from('rezept_bewertungen').select('*'), sb.from('rezept_notizen').select('*').order('erstellt_am'),
        sb.from('wochenplan').select('*').gte('datum', plus(heute(), -60))]);
      if (ok(darf) !== true) throw new NichtFreigeschaltet();
      const name = ok(nutzer).find((n) => n.email?.toLowerCase() === email?.toLowerCase())?.name ?? null;
      return { ich: nutzerId, name, nutzer: ok(nutzer).map((n) => n.name), rezepte: ok(rezepte), bewertungen: ok(bewertungen), notizen: ok(notizen), plan: ok(plan) };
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
    /** Eine kleine Änderung übertragen (aenderung.js). Mehrmals senden schadet nicht. */
    async aendere(op) {
      // Ohne gültige Anmeldung würde der Server ablehnen und die Änderung wäre verloren; lieber später noch einmal.
      if (!(await sb.auth.getSession()).data?.session) throw new Error('Anmeldung wird noch erneuert');
      const s = op.satz;
      switch (op.art) {
        case 'bewerten': return ok(await sb.from('rezept_bewertungen').upsert(s).select().single());
        case 'notiz': ok(await sb.from('rezept_notizen').upsert({ id: s.id, rezept_id: s.rezept_id, text: s.text, erstellt_am: s.erstellt_am }, { ignoreDuplicates: true })); return null;
        case 'notizWeg': ok(await sb.from('rezept_notizen').delete().eq('id', op.id)); return null;
        case 'planen': ok(await sb.from('wochenplan').upsert({ id: s.id, datum: s.datum, rezept_id: s.rezept_id, portionen: s.portionen }, { ignoreDuplicates: true })); return null;
        case 'portionen': ok(await sb.from('wochenplan').update({ portionen: op.portionen }).eq('id', op.id)); return null;
        case 'planWeg': ok(await sb.from('wochenplan').delete().eq('id', op.id)); return null;
        default: return null;
      }
    },
    /** Live-Meldungen: f({ tabelle, art, neu, alt }); verbunden() nach jedem (Wieder-)Verbinden. */
    lausche(f, verbunden) {
      const k = sb.channel('rezepte');
      for (const tabelle of ['rezepte', 'rezept_bewertungen', 'rezept_notizen', 'wochenplan'])
        k.on('postgres_changes', { event: '*', schema: 'public', table: tabelle }, (p) => f({ tabelle, art: p.eventType, neu: p.new, alt: p.old }));
      k.subscribe((stand) => { if (stand === 'SUBSCRIBED') verbunden(); });
      return () => { sb.removeChannel(k); };
    },
    async pushSchluessel() { const { data, error } = await sb.functions.invoke('timer-push', { body: {} }); if (error) throw error; return data.schluessel; },
    async timerStellen(t) { ok(await sb.rpc('rezept_timer_stellen', { p_id: t.id, p_sekunden: t.sekunden, p_text: t.text, p_weg: t.weg, p_endpoint: t.endpoint, p_p256dh: t.p256dh, p_auth: t.auth })); },
    async timerWeg(ids) { ok(await sb.rpc('rezept_timer_weg', { p_ids: ids })); },
    async bild(pfad) {
      const c = await globalThis.caches?.open(BILDER).catch(() => null);
      const url = ORT + pfad;
      const da = await c?.match(url);
      if (da) return da.blob();
      const blob = ok(await fotos().download(pfad));
      if (!vergessen) await c?.put(url, new Response(blob)).catch(() => {});
      return blob;
    },
    /** Pfade der Fotos, die schon auf dem Gerät sind. */
    async bilderDa() { const c = await caches.open(BILDER); return new Set((await c.keys()).map((r) => new URL(r.url).pathname.slice(ORT.length))); },
    async bilderWeg(pfade) { const c = await caches.open(BILDER); await Promise.all(pfade.map((p) => c.delete(ORT + p))); },
    async vergessen() { vergessen = true; await globalThis.caches?.delete(BILDER); },
  };
}
