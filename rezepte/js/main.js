import { html } from './vendor/htm.js';
import { render, useEffect, useLayoutEffect, useRef, useState } from './vendor/preact.js';
import { neuerStore } from './data/store.js';
import { NichtFreigeschaltet } from './data/remote.js';
import { neuerImport } from './lib/karten.js';
import { abonniere, aktiviere, beobachteUpdates, meldeWartend, wartenderWorker } from './lib/update.js';
import { leseWahl } from './lib/bring.js';
import { timer } from './lib/timer.js';
import { wegArt } from './lib/weg.js';
import { istTag } from './lib/woche.js';
import { verwirfAlleEntwuerfe } from './lib/entwurf.js';
import { Meldung, StoreKontext, useStore } from './ui/basis.js';
import { Einkauf } from './ui/Einkauf.js';
import { Formular } from './ui/Formular.js';
import { Import, Pruefen } from './ui/Import.js';
import { Kochen } from './ui/Kochen.js';
import { Link } from './ui/Link.js';
import { Liste, vergissListe } from './ui/Liste.js';
import { Login } from './ui/Login.js';
import { Mehr } from './ui/Mehr.js';
import { Rezept } from './ui/Rezept.js';
import { Leiste } from './ui/Rahmen.js';
import { Timer } from './ui/Timer.js';
import { Aussuchen, Woche, vergissWoche } from './ui/Woche.js';

const DEMO = new URLSearchParams(location.search).has('demo');
const lies = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

function App({ abmelden, imp }) {
  const store = useStore();
  const [weg, setWeg] = useState(lies());
  const hoehen = useRef({}); // wie weit jede Seite gerollt war, fürs Zurückkommen
  const hier = useRef(location.hash);
  const [neueVersion, setNeueVersion] = useState(wartenderWorker());
  useEffect(() => {
    const f = () => { hier.current = location.hash; wurzel.dataset.weg = wegArt(); setWeg(lies()); };
    const rolle = () => { hoehen.current[hier.current] = window.scrollY; };
    window.addEventListener('scroll', rolle, { passive: true });
    const frisch = () => { if (document.visibilityState === 'visible') store.laden(); };
    window.addEventListener('hashchange', f); document.addEventListener('visibilitychange', frisch); window.addEventListener('online', frisch);
    store.laden();
    return () => { window.removeEventListener('scroll', rolle); window.removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', frisch); window.removeEventListener('online', frisch); };
  }, []);
  useLayoutEffect(() => { if (weg.length) window.scrollTo(0, wegArt() === 'zurueck' ? hoehen.current[hier.current] ?? 0 : 0); }, [weg]);
  useEffect(() => abonniere(setNeueVersion), []);

  if (store.fehler instanceof NichtFreigeschaltet) return html`<main class="seite nichts"><h1>Noch nicht freigeschaltet</h1>
    <p>Deine Adresse steht noch nicht in der Freigabeliste der Rezepte.</p><button type="button" class="knopf still" onClick=${abmelden}>Abmelden</button></main>`;
  if (!store.geladen) return html`<main class="seite nichts">${store.fehler ? html`<p>Die Rezepte konnten nicht geladen werden. Prüfe die Internetverbindung.</p>
    <button type="button" class="knopf still" onClick=${() => store.laden()}>Noch einmal versuchen</button>` : html`<p>Rezepte werden geladen …</p>`}</main>`;

  const [seite, id, unter] = weg;
  const form = seite === 'neu' || unter === 'bearbeiten';
  const zahl = Number(unter); const portionen = Number.isInteger(zahl) && zahl >= 1 && zahl <= 20 ? zahl : null;
  if (seite === 'kochen') { const [w] = leseWahl(id); return html`<${Kochen} key=${w?.id} id=${w?.id} portionen=${w?.portionen} schritt=${unter} /><${Meldung} />`; }
  const tief = form || ['rezept', 'einkauf', 'karten', 'link', 'pruefen'].includes(seite) || (seite === 'woche' && istTag(id));
  return html`
    ${DEMO && html`<p class="streifen">Vorschau mit erfundenen Rezepten. Nichts wird gespeichert.</p>`}
    ${!DEMO && store.fehler && html`<p class="streifen">Keine Verbindung. Du siehst den zuletzt geladenen Stand.</p>`}
    ${neueVersion && !form && html`<button type="button" class="streifen" onClick=${() => aktiviere(neueVersion)}>Neue Version da. Tippen zum Aktualisieren.</button>`}
    <${Timer} />
    ${form ? html`<${Formular} key=${id ?? 'neu'} id=${id} />` : seite === 'rezept' ? html`<${Rezept} key=${`${id}/${unter}`} id=${id} start=${portionen} />` : seite === 'woche' ? (istTag(id) ? html`<${Aussuchen} key=${id} tag=${id} />` : html`<${Woche} />`) : seite === 'einkauf' ? html`<${Einkauf} key=${id} auswahl=${id} ausWoche=${unter === 'woche'} />` : seite === 'karten' ? html`<${Import} imp=${imp} />` : seite === 'link' ? html`<${Link} />` : seite === 'pruefen' ? html`<${Pruefen} />` : seite === 'mehr' ? html`<${Mehr} abmelden=${abmelden} />` : html`<${Liste} />`}
    <div class=${`leisten-platz ${tief ? 'tief' : ''} ${form ? 'form' : ''}`}><${Leiste} an=${seite === 'mehr' || seite === 'karten' ? 3 : seite === 'woche' || unter === 'woche' ? 1 : 0} /></div>
    <${Meldung} />`;
}

const wurzel = document.getElementById('app');
const zeigeApp = (store, abmelden) => render(html`<${StoreKontext.Provider} value=${store}><${App} abmelden=${abmelden} imp=${neuerImport(store)} /><//>`, wurzel);

async function start() {
  if (DEMO) { const { demoApi } = await import('./data/demo.js'); zeigeApp(neuerStore(demoApi(), null)); return; }
  const [sbm, { remoteApi }] = await Promise.all([import('./data/supabase.js'), import('./data/remote.js')]);
  const sb = await sbm.getClient();
  let store = null; let wer = null;
  const drin = (session) => {
    if (wer === session.user.id) return;
    wer = session.user.id;
    store = neuerStore(remoteApi(sb, wer)); store.ausGeraet(wer);
    render(null, wurzel);
    zeigeApp(store, async () => { await sb.auth.signOut({ scope: 'local' }).catch(() => {}); });
  };
  const s = sbm.storedSession();
  if (s) drin(s);
  sbm.onAuthChange(sb, async (ereignis, session) => {
    if (ereignis === 'SIGNED_IN') { drin(session); return; }
    // Abgemeldet: nichts bleibt auf dem Gerät zurück.
    if (store) { await store.vergessen().catch(() => {}); verwirfAlleEntwuerfe(); vergissListe(); vergissWoche(); timer.vergiss(); }
    store = null; wer = null;
    render(null, wurzel);
    render(html`<${Login} auth=${{ requestCode: (e) => sbm.requestCode(sb, e), verifyCode: (e, c) => sbm.verifyCode(sb, e, c) }} />`, wurzel);
  });
}
start();

if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((r) => beobachteUpdates(r, meldeWartend), () => {});
