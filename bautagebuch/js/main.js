import { render } from './vendor/preact.js';
import { html } from './vendor/htm.js';
import { useState, useEffect, useLayoutEffect, useRef } from './vendor/preact.js';
import { SUPABASE_URL } from './config.js';
import { ApiContext, useApi } from './data/api.js';
import { imEingang } from './data/inbox.js';
import { openQueue } from './lib/queue.js';
import { SyncBadge } from './ui/SyncBadge.js';
import { UpdateHinweis } from './ui/UpdateHinweis.js';
import { Symbol } from './ui/symbole.js';
import { beobachteTastatur } from './lib/tastatur.js';
import { beobachteUpdates, meldeWartend } from './lib/update.js';

export const ROUTES = ['grundriss', 'tagebuch', 'eingang', 'gewerke', 'kosten', 'einrichtung', 'papierkorb', 'hilfe'];
const TABS = [
  { route: 'grundriss', label: 'Grundriss' },
  { route: 'tagebuch', label: 'Tagebuch' },
  { route: 'eingang', label: 'Eingang' },
  { route: 'gewerke', label: 'Gewerke' },
  { route: 'kosten', label: 'Kosten' },
];
const views = {};

/** Seiten melden sich hier an, damit main.js ohne Zirkelimporte bleibt. */
export function registerView(route, component) { views[route] = component; }

export function currentRoute() {
  const r = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
  return ROUTES.includes(r) ? r : 'grundriss';
}

export function navigate(route) { location.hash = `#/${route}`; }

export function Shell({ warteschlange = 0, syncFehler = null, demo = false }) {
  const api = useApi();
  const [route, setRoute] = useState(currentRoute());
  const [badges, setBadges] = useState({});
  useEffect(() => {
    const f = (e) => {
      // Für „‹ Zurück“ in der Hilfe: die zuletzt besuchte Seite außerhalb der Hilfe merken.
      const alt = e?.oldURL ? `#${e.oldURL.split('#')[1] ?? ''}` : '';
      if (alt.length > 2 && !alt.startsWith('#/hilfe')) try { sessionStorage.setItem('bautagebuch-vorher', alt); } catch { /* privat */ }
      setRoute(`${currentRoute()}|${location.hash}`);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  // Zahl im Menü: Fotos im Eingang. Neu berechnet bei jedem Seitenwechsel und nach Uploads.
  useEffect(() => {
    api?.list('fotos').then((fotos) => setBadges({ eingang: fotos.filter(imEingang).length })).catch(() => {});
  }, [route, warteschlange]);
  const name = route.split('|')[0];
  const View = views[name];
  return html`
    ${demo && html`<div class="demo">Vorschau ohne Server – nichts wird gespeichert.</div>`}
    <${Meldeleiste}>
      <${UpdateHinweis} />
      <${SyncBadge} count=${warteschlange} fehler=${syncFehler} />
    <//>
    <main class="view" data-route=${name}>${View ? html`<${View} key=${route} />` : html`<p class="leer">${name}</p>`}</main>
    <${Leiste} name=${name} badges=${badges} />`;
}

/** Streifen oben (neue Version, Upload). Die schwebende Kopfzeile beginnt darunter: Höhe als --oben an <html>. */
function Meldeleiste({ children }) {
  const el = useRef(null);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    const r = new ResizeObserver(() => document.documentElement.style.setProperty('--oben', `${el.current?.offsetHeight ?? 0}px`));
    r.observe(el.current);
    return () => r.disconnect();
  }, []);
  return html`<div class="meldeleiste" ref=${el}>${children}</div>`;
}

/** Kopfzeilen: ab 40 px Scrollweg wird der Titel klein. Bei offenem Pop-up steht die Seite fest, dann nichts ändern. */
function beobachteScrollen() {
  const w = document.documentElement;
  addEventListener('scroll', () => { if (!w.classList.contains('blatt-offen')) w.classList.toggle('gescrollt', scrollY > 40); }, { passive: true });
}

/** Leiste: am Handy unten als Milchglas-Pille, ab 700 px Breite fest am linken Rand; eine Pille hinter dem aktiven Reiter gleitet beim Wechsel hinüber
 *  und wird dabei kurz zur „Lupe“ (Klasse gleitet). Ohne aktiven Reiter (Einstellungen, Hilfe) ist sie aus. */
function Leiste({ name, badges }) {
  const nav = useRef(null);
  const vorher = useRef(null);
  const zeit = useRef(0);
  const setzen = (animiert) => {
    const n = nav.current; if (!n) return;
    const a = n.querySelector('a[aria-current=page]');
    n.classList.toggle('ohne-pille', !a);
    if (!a) { vorher.current = null; return; }
    const wechsel = animiert && vorher.current !== null && vorher.current !== name;
    const p = n.querySelector('.tabs-pille');
    if (!wechsel) n.classList.add('ohne-anim');
    p.style.setProperty('--x', `${a.offsetLeft}px`);
    p.style.setProperty('--b', `${a.offsetWidth}px`);
    p.style.setProperty('--y', `${a.offsetTop}px`);
    p.style.setProperty('--h', `${a.offsetHeight}px`);
    if (!wechsel) { void p.offsetWidth; n.classList.remove('ohne-anim'); }
    vorher.current = name;
    if (wechsel) {
      n.classList.add('gleitet');
      clearTimeout(zeit.current);
      zeit.current = setTimeout(() => n.classList.remove('gleitet'), 240);
    }
  };
  useLayoutEffect(() => setzen(true), [name]);
  useEffect(() => {
    const f = () => setzen(false);
    addEventListener('resize', f);
    document.fonts?.ready?.then(f);
    return () => { removeEventListener('resize', f); clearTimeout(zeit.current); };
  }, []);
  return html`<nav class="tabs" ref=${nav}>
    <span class="tabs-pille" aria-hidden="true"></span>
    <img class="tabs-logo" src="icons/icon-192.png" alt="" width="52" height="52" />
    ${TABS.map((t) => html`<a href=${'#/' + t.route} class=${t.route === name ? 'aktiv' : ''} aria-current=${t.route === name ? 'page' : undefined} data-route=${t.route}>
      <span class="sym"><${Symbol} name=${t.route} size=${21} /></span><span class="tabs-text">${t.label}</span>${badges[t.route] ? html`<span class="badge">${badges[t.route]}</span>` : ''}</a>`)}
  </nav>`;
}

async function start(root) {
  await import('./ui/views.js'); // registriert alle Seiten
  const queue = await openQueue();
  const demo = !SUPABASE_URL || new URLSearchParams(location.search).has('demo');
  if (demo) {
    const { createMemoryApi } = await import('./data/memory.js');
    const { demoSeed, demoBlobs } = await import('./data/demo.js');
    const api = createMemoryApi({ queue, seed: demoSeed(), seedBlobs: demoBlobs() });
    window.__btApi = api;
    render(html`<${ApiContext.Provider} value=${api}><${Shell} demo=${true} /><//>`, root);
    return;
  }
  const [{ getClient, requestCode, verifyCode, onAuthChange, storedSession }, { createRemoteApi }, { withOfflineCache }, { createLazyApi }, { AuthGate }] =
    await Promise.all([import('./data/supabase.js'), import('./data/remote.js'), import('./data/offline.js'), import('./data/lazy.js'), import('./ui/Login.js')]);
  // Die Supabase-Bibliothek (gut 200 KB) lädt im Hintergrund; mit gespeicherter Sitzung erscheint die App sofort.
  const clientP = getClient();
  const auth = {
    requestCode: async (e) => requestCode(await clientP, e),
    verifyCode: async (e, c) => verifyCode(await clientP, e, c),
    onAuthChange: (cb) => { clientP.then((client) => onAuthChange(client, cb)); },
  };
  const sofort = storedSession();
  function App() {
    const [api, setApi] = useState(null);
    const [wartend, setWartend] = useState(0);
    const [syncFehler, setSyncFehler] = useState(null);
    // Nutzer aus der Sitzung nehmen – keine Netzabfrage beim Start (offline im Keller).
    const signedIn = async (session) => {
      const user = session?.user;
      if (!user) return;
      const me = { id: user.id, email: user.email };
      const remote = clientP.then((client) => createRemoteApi({ client, queue, me, onQueueChange: (n, f) => { setWartend(n); setSyncFehler(f); } }));
      setApi(await withOfflineCache(createLazyApi(remote, { me, queue })));
    };
    return html`<${AuthGate} auth=${auth} sofort=${sofort} onSignedIn=${signedIn}>
      ${api ? html`<${ApiContext.Provider} value=${api}><${Shell} warteschlange=${wartend} syncFehler=${syncFehler} /><//>` : html`<p class="hinweis">Lädt …</p>`}
    <//>`;
  }
  render(html`<${App} />`, root);
}

if (typeof window !== 'undefined' && !globalThis.__BT_TEST__) {
  beobachteScrollen();
  beobachteTastatur();
  start(document.getElementById('app'));
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then((reg) => beobachteUpdates(reg, meldeWartend)).catch(() => {});
  }
}
