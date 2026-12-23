// Datenschicht, die schon vor dem Supabase-Client bereitsteht: Aufrufe warten intern, bis er geladen ist.
// So erscheint die Oberfläche mit gespeicherter Sitzung sofort (aus dem Offline-Speicher).
const FUNKTIONEN = ['list', 'listDeleted', 'insert', 'update', 'upsert', 'softDelete', 'restore', 'history', 'url', 'urls', 'put', 'spartipps', 'belegLesen', 'onedriveStand', 'onedriveErledigt', 'onedriveAbgleich', 'syncNow'];

export function createLazyApi(remote, { me, queue }) {
  const api = { me, queue };
  for (const f of FUNKTIONEN) api[f] = (...args) => remote.then((r) => r[f](...args));
  return api;
}
