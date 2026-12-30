// Service Worker: hält die Rezepte-App offline verfügbar.
importScripts('js/lib/sw-strategie.js');
// Nach jeder Änderung an App-Dateien: node tools/sw-liste.mjs && node tools/sw-version.mjs
const CACHE = 'rezepte-v16';
const INHALT = '30b4377b3326ca0d';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/main.js', 'js/config.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/bricolage-grotesque-latin-opsz-normal.woff2',
  'js/ui/Einkauf.js',
  'js/ui/Formular.js',
  'js/ui/Import.js',
  'js/ui/Karte.js',
  'js/ui/Kochen.js',
  'js/ui/Link.js',
  'js/ui/Liste.js',
  'js/ui/Login.js',
  'js/ui/Mehr.js',
  'js/ui/Rahmen.js',
  'js/ui/Rezept.js',
  'js/ui/Timer.js',
  'js/ui/Woche.js',
  'js/ui/basis.js',
  'js/data/demo.js',
  'js/data/remote.js',
  'js/data/store.js',
  'js/data/supabase.js',
  'js/lib/bild.js',
  'js/lib/bildvergleich.js',
  'js/lib/bring.js',
  'js/lib/entwurf.js',
  'js/lib/karten.js',
  'js/lib/kochen.js',
  'js/lib/suche.js',
  'js/lib/sw-strategie.js',
  'js/lib/timer.js',
  'js/lib/update.js',
  'js/lib/wach.js',
  'js/lib/weg.js',
  'js/lib/woche.js',
  'js/lib/zutaten.js',
  'js/vendor/htm.js',
  'js/vendor/preact.js',
  'js/vendor/supabase.js',
];

self.addEventListener('install', (e) => {
  // Kein skipWaiting: die neue Version wartet, bis man in der App auf „Neue Version“ tippt.
  // So laufen nie alte und neue Dateien gemischt.
  // cache: 'reload' – am HTTP-Cache vorbei, sonst landen bis zu 10 min alte Dateien (GitHub Pages) in der neuen Version.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('message', (e) => { if (e.data?.typ === 'aktivieren') self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('rezepte-v') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Speicher zuerst; jede Version bleibt in sich geschlossen (js/lib/sw-strategie.js).
  e.respondWith(caches.open(CACHE).then((cache) =>
    self.btCache.antworte(e.request, { cache, netz: (r) => fetch(r), imHintergrund: (p) => e.waitUntil(p) })));
});
