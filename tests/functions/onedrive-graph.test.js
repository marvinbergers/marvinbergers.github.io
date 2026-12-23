import { describe, it, expect } from 'vitest';
import { onedrive, erneuere, Abgemeldet } from '../../supabase/functions/onedrive-abgleich/graph.ts';
import { Voruebergehend } from '../../supabase/functions/onedrive-abgleich/ablauf.ts';
const antwort = (status, body) => new Response(JSON.stringify(body), { status });
const ordner = { rechnungen: 'Haus/02 Ä/Rechnungen', angebote: 'Haus/05', eingang: '0) Eingang' };
function netz(regeln) { const rufe = []; const f = async (url, init = {}) => { rufe.push([init.method ?? 'GET', url]); for (const [m, r] of regeln) if (url.includes(m)) return r(init); throw new Error(`unerwartet ${url}`); }; f.rufe = rufe; return f; }

describe('OneDrive-Zugriff', () => {
  it('liest Unterordner und weitere Seiten, im Eingang nur die oberste Ebene', async () => {
    const f = netz([['seite2', () => antwort(200, { value: [{ id: 'c', name: 'c.pdf', file: {} }] })], ['items/u1/children', () => antwort(200, { value: [{ id: 'b', name: 'b.pdf', file: {} }] })],
      [':/children', () => antwort(200, { value: [{ id: 'a', name: 'a.pdf', file: {} }, { id: 'u1', folder: {} }], '@odata.nextLink': 'https://graph.microsoft.com/seite2' })]]);
    const od = onedrive('t', ordner, f);
    expect((await od.liste('rechnungen')).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect((await od.liste('eingang')).map((x) => x.id)).toEqual(['a', 'c']);
    expect(f.rufe[0][1]).toContain('Haus/02%20%C3%84/Rechnungen:/children');
  });
  it('lädt nichts außerhalb der gesehenen Ordner', async () => {
    const f = netz([]); await expect(onedrive('t', ordner, f).laden('fremd')).rejects.toThrow('außerhalb'); expect(f.rufe).toHaveLength(0);
  });
  it('überschreibt nie: gleicher Name meldet Konflikt', async () => {
    const f = netz([['conflictBehavior=fail', () => antwort(409, {})], ['RE%20A.pdf', () => antwort(200, { id: 'da' })]]);
    expect(await onedrive('t', ordner, f).hochladen('angebote', 'RE A.pdf', new Uint8Array(1), 'application/pdf')).toEqual({ konflikt: true, id: 'da', name: 'RE A.pdf' });
  });
  it('fehlender Ordner und Auslastung brechen den Lauf ab', async () => {
    for (const s of [404, 429, 503, 401]) await expect(onedrive('t', ordner, netz([['', () => antwort(s, {})]])).liste('angebote')).rejects.toBeInstanceOf(Voruebergehend);
  });
  it('abgelaufene Anmeldung ist erkennbar, Netzfehler nicht als solche', async () => {
    await expect(erneuere('c', 'r', async () => antwort(400, { error: 'invalid_grant' }))).rejects.toBeInstanceOf(Abgemeldet);
    await expect(erneuere('c', 'r', async () => { throw new Error('x'); })).rejects.not.toBeInstanceOf(Abgemeldet);
    expect(await erneuere('c', 'alt', async () => antwort(200, { access_token: 'z' }))).toEqual({ zugriff: 'z', refresh: 'alt' });
  });
});
