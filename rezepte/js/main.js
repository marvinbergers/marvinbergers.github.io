import { html } from './vendor/htm.js';
import { render, useEffect, useState } from './vendor/preact.js';
import { neuerStore } from './data/store.js';
import { NichtFreigeschaltet } from './data/remote.js';
import { neuerImport } from './lib/karten.js';
import { abonniere, aktiviere, beobachteUpdates, meldeWartend, wartenderWorker } from './lib/update.js';
import { verwirfAlleEntwuerfe } from './lib/entwurf.js';
import { Meldung, StoreKontext, Symbol, useStore } from './ui/basis.js';
import { Einkauf } from './ui/Einkauf.js';
import { Formular } from './ui/Formular.js';
import { Import, Pruefen } from './ui/Import.js';
import { Liste, vergissListe } from './ui/Liste.js';
import { Login } from './ui/Login.js';
import { Mehr } from './ui/Mehr.js';
import { Rezept } from './ui/Rezept.js';

const DEMO = new URLSearchParams(location.search).has('demo');
const lies = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);

function App({ abmelden, imp }) {
  const store = useStore();
  const [weg, setWeg] = useState(lies());
  const [neueVersion, setNeueVersion] = useState(wartenderWorker());
  useEffect(() => {
    const f = () => { const w = lies(); if (w.length) window.scrollTo(0, 0); setWeg(w); };
    const frisch = () => { if (document.visibilityState === 'visible') store.laden(); };
    window.addEventListener('hashchange', f); document.addEventListener('visibilitychange', frisch); window.addEventListener('online', frisch);
    store.laden();
    return () => { window.removeEventListener('hashchange', f); document.removeEventListener('visibilitychange', frisch); window.removeEventListener('online', frisch); };
  }, []);
  useEffect(() => abonniere(setNeueVersion), []);

  if (store.fehler instanceof NichtFreigeschaltet) return html`<main class="seite nichts"><h1>Noch nicht freigeschaltet</h1>
    <p>Deine Adresse steht noch nicht in der Freigabeliste der Rezepte.</p><button type="button" class="knopf still" onClick=${abmelden}>Abmelden</button></main>`;
  if (!store.geladen) return html`<main class="seite nichts">${store.fehler ? html`<p>Die Rezepte konnten nicht geladen werden. Prüfe die Internetverbindung.</p>
    <button type="button" class="knopf still" onClick=${() => store.laden()}>Noch einmal versuchen</button>` : html`<p>Rezepte werden geladen …</p>`}</main>`;

  const [seite, id, unter] = weg;
  const form = seite === 'neu' || unter === 'bearbeiten';
  const tab = (ziel, name, text, an) => html`<a href=${ziel} aria-current=${an ? 'page' : undefined}><${Symbol} name=${name} /><span>${text}</span></a>`;
  return html`
    ${DEMO && html`<p class="streifen">Vorschau mit erfundenen Rezepten. Nichts wird gespeichert.</p>`}
    ${!DEMO && store.fehler && html`<p class="streifen">Keine Verbindung. Du siehst den zuletzt geladenen Stand.</p>`}
    ${neueVersion && !form && html`<button type="button" class="streifen" onClick=${() => aktiviere(neueVersion)}>Neue Version da. Tippen zum Aktualisieren.</button>`}
    ${form ? html`<${Formular} key=${id ?? 'neu'} id=${id} />` : seite === 'rezept' ? html`<${Rezept} key=${id} id=${id} />` : seite === 'einkauf' ? html`<${Einkauf} key=${id} auswahl=${id} />` : seite === 'karten' ? html`<${Import} imp=${imp} />` : seite === 'pruefen' ? html`<${Pruefen} />` : seite === 'mehr' ? html`<${Mehr} abmelden=${abmelden} />` : html`<${Liste} />`}
    ${!form && html`<nav class="tabs" aria-label="Bereiche">${tab('#/', 'rezepte', 'Rezepte', !seite || ['rezept', 'pruefen', 'einkauf'].includes(seite))}${tab('#/neu', 'neu', 'Neu', seite === 'karten')}${tab('#/mehr', 'mehr', 'Mehr', seite === 'mehr')}</nav>`}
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
    if (store) { await store.vergessen().catch(() => {}); verwirfAlleEntwuerfe(); vergissListe(); }
    store = null; wer = null;
    render(null, wurzel);
    render(html`<${Login} auth=${{ requestCode: (e) => sbm.requestCode(sb, e), verifyCode: (e, c) => sbm.verifyCode(sb, e, c) }} />`, wurzel);
  });
}
start();

if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then((r) => beobachteUpdates(r, meldeWartend), () => {});
