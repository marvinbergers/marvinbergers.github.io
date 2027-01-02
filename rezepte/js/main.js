import { html } from './vendor/htm.js';
import { render, useEffect, useLayoutEffect, useRef, useState } from './vendor/preact.js';
import { neuerStore } from './data/store.js';
import { neueKlingel } from './data/klingel.js';
import { neuerVorrat } from './data/vorrat.js';
import { NichtFreigeschaltet } from './data/remote.js';
import { neuerImport } from './lib/karten.js';
import { abonniere, aktiviere, beobachteUpdates, meldeWartend, wartenderWorker } from './lib/update.js';
import { leseWahl } from './lib/bring.js';
import { timer } from './lib/timer.js';
import { wegArt } from './lib/weg.js';
import { istTag } from './lib/woche.js';
import { verwirfAlleEntwuerfe } from './lib/entwurf.js';
import { Meldung, StoreKontext, melde, useStore } from './ui/basis.js';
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
  const [netz, setNetz] = useState(navigator.onLine !== false);
  const [neueVersion, setNeueVersion] = useState(wartenderWorker());
  useEffect(() => {
    const f = () => { hier.current = location.hash; wurzel.dataset.weg = wegArt(); setWeg(lies()); };
    const rolle = () => { hoehen.current[hier.current] = window.scrollY; };
    window.addEventListener('scroll', rolle, { passive: true });
    const verbindung = () => setNetz(navigator.onLine !== false);
    window.addEventListener('online', verbindung); window.addEventListener('offline', verbindung);
    const frisch = () => { if (document.visibilityState === 'visible') store.laden(); };
    window.addEventListener('hashchange', f); document.addEventListener('visibilitychange', frisch); window.addEventListener('online', frisch);
    store.laden();
    return () => { window.removeEventListener('online', verbindung); window.removeEventListener('offline', verbindung); window.removeEventListener('scroll', rolle); window.removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', frisch); window.removeEventListener('online', frisch); };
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
    ${!DEMO && (store.fehler || !netz) && html`<p class="streifen" role="status">Keine Verbindung. ${store.offen ? 'Deine Änderungen sind gemerkt und werden später übertragen.' : 'Du siehst den zuletzt geladenen Stand.'}</p>`}
    ${neueVersion && !form && html`<button type="button" class="streifen" onClick=${() => aktiviere(neueVersion)}>Neue Version da. Tippen zum Aktualisieren.</button>`}
    <${Timer} />
    ${form ? html`<${Formular} key=${id ?? 'neu'} id=${id} />` : seite === 'rezept' ? html`<${Rezept} key=${`${id}/${unter}`} id=${id} start=${portionen} />` : seite === 'woche' ? (istTag(id) ? html`<${Aussuchen} key=${id} tag=${id} />` : html`<${Woche} />`) : seite === 'einkauf' ? html`<${Einkauf} key=${id} auswahl=${id} ausWoche=${unter === 'woche'} />` : seite === 'karten' ? html`<${Import} imp=${imp} />` : seite === 'link' ? html`<${Link} />` : seite === 'pruefen' ? html`<${Pruefen} />` : seite === 'mehr' ? html`<${Mehr} abmelden=${abmelden} />` : html`<${Liste} />`}
    <div class=${`leisten-platz ${tief ? 'tief' : ''} ${form ? 'form' : ''}`}><${Leiste} an=${seite === 'mehr' || seite === 'karten' ? 3 : seite === 'woche' || unter === 'woche' ? 1 : 0} /></div>
    <${Meldung} />`;
}

const wurzel = document.getElementById('app');
const zeigeApp = (store, abmelden) => render(html`<${StoreKontext.Provider} value=${store}><${App} abmelden=${abmelden} imp=${neuerImport(store)} /><//>`, wurzel);

const WAS = { bewerten: 'Deine Bewertung', notiz: 'Deine Notiz', notizWeg: 'Das Löschen der Notiz', planen: 'Das Einplanen', portionen: 'Die Portionszahl', planWeg: 'Das Entfernen aus dem Plan' };

async function start() {
  if (DEMO) { const { demoApi } = await import('./data/demo.js'); zeigeApp(neuerStore(demoApi(), null)); return; }
  const [sbm, { remoteApi }] = await Promise.all([import('./data/supabase.js'), import('./data/remote.js')]);
  const sb = await sbm.getClient();
  let store = null; let wer = null;
  const drin = (session) => {
    if (wer === session.user.id) return;
    wer = session.user.id;
    const api = remoteApi(sb, wer, session.user.email);
    store = neuerStore(api); store.ausGeraet(wer);
    store.beiAblehnung((op) => melde(`${WAS[op.art]} konnte nicht gespeichert werden und ist zurückgenommen.`));
    store.vorrat = neuerVorrat(store, api); store.klingel = neueKlingel(api); store.lausche();
    render(null, wurzel);
    zeigeApp(store, async () => {
      if (store.offen && !confirm('Einige Änderungen sind noch nicht übertragen und gehen beim Abmelden verloren. Trotzdem abmelden?')) return;
      await Promise.race([store.klingel.ausschalten(), new Promise((ok) => setTimeout(ok, 3000))]); // solange die Anmeldung noch gilt
      await sb.auth.signOut({ scope: 'local' }).catch(() => {}); });
  };
  const s = sbm.storedSession();
  if (s) drin(s);
  sbm.onAuthChange(sb, async (ereignis, session) => {
    if (ereignis === 'SIGNED_IN') { drin(session); return; }
    // Abgemeldet: nichts bleibt auf dem Gerät zurück.
    if (store) { store.vorrat.beende(); store.klingel.ausschalten(); store.klingel.beende(); await store.vergessen().catch(() => {}); verwirfAlleEntwuerfe(); vergissListe(); vergissWoche(); timer.vergiss(); }
    store = null; wer = null;
    render(null, wurzel);
    render(html`<${Login} auth=${{ requestCode: (e) => sbm.requestCode(sb, e), verifyCode: (e, c) => sbm.verifyCode(sb, e, c) }} />`, wurzel);
  });
}
start();

// Tipp auf eine Timer-Nachricht führt zum passenden Schritt.
navigator.serviceWorker?.addEventListener('message', (e) => { if (e.data?.typ === 'gehe') location.hash = e.data.weg; });
if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((r) => beobachteUpdates(r, meldeWartend), () => {});
