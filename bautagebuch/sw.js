// Service Worker: hält die App-Hülle offline verfügbar und nimmt geteilte Fotos (Android) an.
importScripts('js/lib/share-target.js', 'js/lib/sw-strategie.js');
// Version der App auf den Handys. Nach jeder Änderung an App-Dateien: node tools/sw-version.mjs
// (zählt CACHE hoch und trägt INHALT ein; ein Test schlägt fehl, wenn es vergessen wurde).
const CACHE = 'bautagebuch-v78';
const INHALT = '9a89f3773c682f28';
const SHELL = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/main.js', 'js/config.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/manrope-latin-wght-normal.woff2',
  'js/ui/Bestaetigung.js',
  'js/ui/Blatt.js',
  'js/ui/CategoryPicker.js',
  'js/ui/Checkliste.js',
  'js/ui/DayEntry.js',
  'js/ui/Diary.js',
  'js/ui/EingangVollbild.js',
  'js/ui/EintragBlatt.js',
  'js/ui/FloorPlan.js',
  'js/ui/FotoAnsicht.js',
  'js/ui/GewerkPlan.js',
  'js/ui/Gewerke.js',
  'js/ui/GrundrissView.js',
  'js/ui/Hilfe.js',
  'js/ui/History.js',
  'js/ui/Inbox.js',
  'js/ui/Kosten.js',
  'js/ui/KostenCharts.js',
  'js/ui/KostenEintrag.js',
  'js/ui/KostenFormulare.js',
  'js/ui/KostenGewerk.js',
  'js/ui/KostenSeiten.js',
  'js/ui/Login.js',
  'js/ui/RaumEditor.js',
  'js/ui/Seitenkopf.js',
  'js/ui/Setup.js',
  'js/ui/Share.js',
  'js/ui/StellePanel.js',
  'js/ui/SyncBadge.js',
  'js/ui/Trash.js',
  'js/ui/UpdateHinweis.js',
  'js/ui/capture.js',
  'js/ui/hooks.js',
  'js/ui/symbole.js',
  'js/ui/views.js',
  'js/data/actions.js',
  'js/data/api.js',
  'js/data/archiv.js',
  'js/data/demo.js',
  'js/data/diary.js',
  'js/data/inbox.js',
  'js/data/lazy.js',
  'js/data/memory.js',
  'js/data/offline.js',
  'js/data/remote.js',
  'js/data/storage.js',
  'js/data/supabase.js',
  'js/data/sync.js',
  'js/lib/belegLesen.js',
  'js/lib/days.js',
  'js/lib/filter.js',
  'js/lib/frequency.js',
  'js/lib/geometry.js',
  'js/lib/hilfe.js',
  'js/lib/hours.js',
  'js/lib/keys.js',
  'js/lib/kosten.js',
  'js/lib/photo.js',
  'js/lib/polygon.js',
  'js/lib/queue.js',
  'js/lib/rooms.js',
  'js/lib/share-target.js',
  'js/lib/sw-strategie.js',
  'js/lib/tagebuch.js',
  'js/lib/tastatur.js',
  'js/lib/update.js',
  'js/lib/weather.js',
  'js/lib/zeitplan.js',
  'js/vendor/exifr.js',
  'js/vendor/fflate.js',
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
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bautagebuch-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === 'POST' && url.pathname.endsWith('/bautagebuch/teilen')) {
    e.respondWith(self.btShare.handleShare(e.request, self.btShare.addSharedIdb));
    return;
  }
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Speicher zuerst; jede Version bleibt in sich geschlossen (js/lib/sw-strategie.js).
  e.respondWith(caches.open(CACHE).then((cache) =>
    self.btCache.antworte(e.request, { cache, netz: (r) => fetch(r), imHintergrund: (p) => e.waitUntil(p) })));
});
