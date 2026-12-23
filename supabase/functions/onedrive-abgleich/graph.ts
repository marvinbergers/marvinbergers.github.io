// Zugriff auf OneDrive (Microsoft Graph), fest auf die drei eingestellten Ordner begrenzt. Kein Löschen, kein Verschieben.
import { Voruebergehend } from './ablauf.ts';

const GRAPH = 'https://graph.microsoft.com/v1.0';
export const LOGIN = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/';
export const SCOPE = 'Files.ReadWrite offline_access';
export class Abgemeldet extends Voruebergehend {}

export async function erneuere(clientId: string, refresh: string, hole = fetch) {
  const r = await hole(`${LOGIN}token`, { method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', client_id: clientId, refresh_token: refresh, scope: SCOPE }) })
    .catch(() => { throw new Voruebergehend('Microsoft ist nicht erreichbar'); });
  const j = await r.json().catch(() => ({}));
  if (r.ok && j.access_token) return { zugriff: j.access_token as string, refresh: (j.refresh_token ?? refresh) as string };
  if (['invalid_grant', 'interaction_required', 'invalid_client', 'unauthorized_client'].includes(j.error)) throw new Abgemeldet('OneDrive-Anmeldung abgelaufen, bitte neu verbinden');
  throw new Voruebergehend(`Microsoft-Anmeldung antwortet mit Fehler ${r.status}`);
}

const pfadUrl = (p: string) => p.split('/').map(encodeURIComponent).join('/');

export function onedrive(zugriff: string, ordner: Record<string, string>, hole = fetch) {
  const erlaubt = new Set<string>(); // nur Dateien, die in den drei Ordnern gesehen wurden
  const ruf = async (url: string, init: RequestInit = {}) => {
    const r = await hole(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${zugriff}` } })
      .catch(() => { throw new Voruebergehend('OneDrive ist nicht erreichbar'); });
    if (r.status === 429 || r.status >= 500 || r.status === 401) throw new Voruebergehend(`OneDrive antwortet mit Fehler ${r.status}`);
    return r;
  };
  const pfad = (o: string) => { if (!ordner[o]) throw new Error(`Ordner nicht eingestellt: ${o}`); return ordner[o]; };
  async function kinder(start: string, o: string, tiefe: number): Promise<any[]> {
    const out: any[] = [];
    let url: string | null = start;
    while (url) {
      const r: Response = await ruf(url);
      if (r.status === 404) throw new Voruebergehend(`OneDrive-Ordner nicht gefunden (${o}). Wurde er umbenannt?`);
      if (!r.ok) throw new Voruebergehend(`OneDrive antwortet mit Fehler ${r.status}`);
      const j: any = await r.json();
      for (const x of j.value) {
        if (x.file) { erlaubt.add(x.id); out.push({ id: x.id, name: x.name, ordner: o, groesse: x.size, geaendert: x.lastModifiedDateTime }); }
        else if (x.folder && tiefe > 0) out.push(...await kinder(`${GRAPH}/me/drive/items/${x.id}/children?$top=200`, o, tiefe - 1));
      }
      url = j['@odata.nextLink'] ?? null;
    }
    return out;
  }
  return {
    // Kostenordner samt Unterordnern, vom Eingang nur die oberste Ebene.
    liste: (o: string) => kinder(`${GRAPH}/me/drive/root:/${pfadUrl(pfad(o))}:/children?$top=200`, o, o === 'eingang' ? 0 : 3),
    async laden(id: string) {
      if (!erlaubt.has(id)) throw new Error('Datei liegt außerhalb der erlaubten Ordner');
      const r = await ruf(`${GRAPH}/me/drive/items/${id}/content`);
      if (!r.ok) throw new Error(`Datei nicht ladbar (${r.status})`);
      return new Uint8Array(await r.arrayBuffer());
    },
    async hochladen(o: string, name: string, bytes: Uint8Array, typ: string) {
      const ziel = `${GRAPH}/me/drive/root:/${pfadUrl(`${pfad(o)}/${name}`)}`;
      const r = await ruf(`${ziel}:/content?@microsoft.graph.conflictBehavior=fail`, { method: 'PUT', body: bytes as BodyInit, headers: { 'Content-Type': typ } });
      if (r.status === 409) {
        const da = await (await ruf(ziel)).json();
        erlaubt.add(da.id);
        return { konflikt: true, id: da.id as string, name };
      }
      if (!r.ok) throw new Error(`Ablegen in OneDrive nicht möglich (${r.status})`);
      const j = await r.json();
      erlaubt.add(j.id);
      return { id: j.id as string, name: j.name as string };
    },
  };
}
