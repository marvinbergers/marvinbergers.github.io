// Ladestrategie des Service Workers: wird dort per importScripts geladen und in Tests importiert.
// Speicher zuerst (sofortiger Start auch im Funkloch), das Netz aktualisiert den Speicher im Hintergrund.
(function (g) {
  async function antworte(request, { cache, netz, imHintergrund }) {
    const ausNetz = netz(request).then((res) => {
      if (res.ok) return cache.put(request, res.clone()).then(() => res);
      return res;
    });
    const gespeichert = await cache.match(request, { ignoreSearch: true });
    if (gespeichert) {
      imHintergrund(ausNetz.catch(() => null));
      return gespeichert;
    }
    imHintergrund(ausNetz.catch(() => null));
    try {
      return await ausNetz;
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
