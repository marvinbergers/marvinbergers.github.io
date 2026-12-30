// Ladestrategie des Service Workers: wird dort per importScripts geladen und in Tests importiert.
// Speicher zuerst: sofortiger Start auch im Funkloch. Der Speicher einer Version wird nie nachträglich
// überschrieben, damit nie alte und neue Dateien gemischt laufen. Neues kommt nur als neue Version
// (neue CACHE-Nummer in sw.js) und wird nach Tippen auf „Neue Version“ aktiv.
(function (g) {
  async function antworte(request, { cache, netz, imHintergrund }) {
    const gespeichert = await cache.match(request, { ignoreSearch: true });
    if (gespeichert) return gespeichert;
    try {
      const res = await netz(request);
      if (res.ok) imHintergrund(cache.put(request, res.clone()).catch(() => {}));
      return res;
    } catch (e) {
      if (request.mode === 'navigate') {
        const huelle = await cache.match('index.html');
        if (huelle) return huelle;
      }
      throw e; // Module nie durch index.html ersetzen
    }
  }

  g.btCache = { antworte };
})(typeof self !== 'undefined' ? self : globalThis);
