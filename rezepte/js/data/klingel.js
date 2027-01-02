// Timer-Nachricht: meldet laufende Timer beim Server an, damit das Handy auch gesperrt Bescheid gibt.
import { timer as kuechenTimer } from '../lib/timer.js';
const AN = 'rezepte-klingel'; const GEMELDET = 'rezepte-klingel-gemeldet';
const UUID = /^[0-9a-f-]{36}$/;
const b64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function neueKlingel(api, { timer = kuechenTimer, ablage = globalThis.localStorage, umgebung = globalThis } = {}) {
  const nav = umgebung.navigator;
  const moeglich = !!(nav?.serviceWorker && umgebung.PushManager && umgebung.Notification);
  const erlaubt = () => (moeglich ? umgebung.Notification.permission : 'denied');
  const merke = (k, w) => { try { if (w == null) ablage.removeItem(k); else ablage.setItem(k, w); } catch { /* dann ohne */ } };
  let an = ablage?.getItem(AN) === '1';
  let gemeldet; try { gemeldet = new Set(JSON.parse(ablage?.getItem(GEMELDET) ?? '[]')); } catch { gemeldet = new Set(); }
  let laeuft = false; let nochmal = false; let uhr; let zuletzt = null; let beendet = false;
  const hoerer = new Set(); const melde = () => hoerer.forEach((f) => f());
  const anmeldung = async () => (await nav.serviceWorker.ready).pushManager.getSubscription();

  async function gleiche() {
    if (laeuft) { nochmal = true; return; }
    clearTimeout(uhr); laeuft = true;
    try {
      do {
        nochmal = false;
        const hier = new Set(timer.liste.map((t) => t.id));
        const weg = [...gemeldet].filter((id) => !hier.has(id));
        if (weg.length) {
          nav.serviceWorker.ready.then(async (r) => { for (const id of weg) (await r.getNotifications({ tag: id })).forEach((n) => n.close()); }).catch(() => {});
          await api.timerWeg(weg); weg.forEach((id) => gemeldet.delete(id));
        }
        const neu = an && erlaubt() === 'granted' ? timer.liste.filter((t) => UUID.test(t.id) && !gemeldet.has(t.id) && t.ende > Date.now()) : [];
        if (neu.length) {
          const s = await anmeldung();
          if (!s) { an = false; merke(AN); melde(); break; }
          for (const t of neu) {
            await api.timerStellen({ id: t.id, sekunden: Math.max(0, (t.ende - Date.now()) / 1000), text: [t.titel, t.name].filter(Boolean).join(': ').slice(0, 300), weg: t.weg,
              endpoint: s.endpoint, p256dh: b64u(s.getKey('p256dh')), auth: b64u(s.getKey('auth')) });
            gemeldet.add(t.id);
          }
        }
        merke(GEMELDET, gemeldet.size ? JSON.stringify([...gemeldet]) : null);
      } while (nochmal);
    } catch { if (!beendet) uhr = setTimeout(gleiche, 15_000); } // ohne Netz: gleich wieder, der Timer läuft ja schon
    laeuft = false;
  }
  // Der Timer meldet sich im Sekundentakt; zu tun gibt es nur, wenn einer dazukommt oder verschwindet.
  const pruefe = () => { const k = timer.liste.map((t) => t.id).join(); if (k !== zuletzt) { zuletzt = k; gleiche(); } };
  const ab = moeglich ? timer.abonniere(pruefe) : () => {};
  if (moeglich) pruefe();

  return {
    abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
    /** 'fehlt' (Browser kann es nicht), 'verboten', 'aus', 'an' */
    get stand() { return !moeglich ? 'fehlt' : erlaubt() === 'denied' ? 'verboten' : an && erlaubt() === 'granted' ? 'an' : 'aus'; },
    /** Muss direkt aus einem Tippen kommen, sonst fragt das iPhone nicht. Liefert, ob es jetzt an ist. */
    async einschalten() {
      if (await umgebung.Notification.requestPermission() !== 'granted') { melde(); return false; }
      const r = await nav.serviceWorker.ready;
      if (!await r.pushManager.getSubscription()) await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: await api.pushSchluessel() });
      an = true; merke(AN, '1'); melde(); gleiche();
      return true;
    },
    async ausschalten() {
      an = false; merke(AN); melde();
      const ids = [...gemeldet]; gemeldet.clear(); merke(GEMELDET);
      await Promise.allSettled([anmeldung().then((s) => s?.unsubscribe()), ids.length ? api.timerWeg(ids) : null]);
    },
    beende() { beendet = true; clearTimeout(uhr); ab(); },
  };
}
