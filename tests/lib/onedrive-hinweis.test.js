import { describe, it, expect } from 'vitest';
import { rechne, hinweise } from '../../bautagebuch/js/lib/kosten.js';
const JETZT = Date.parse('2026-12-24T12:00:00Z');
const h = (onedrive) => hinweise(rechne({}), { onedrive, jetzt: JETZT }, '2026-12-24').filter((x) => x.art === 'onedrive');
const ok = { verbunden: true, letzter_lauf: '2026-12-24T11:50:00Z', fehler: null, offen: [] };
describe('Hinweise zum OneDrive-Abgleich', () => {
  it('still, wenn alles läuft oder nichts verbunden ist', () => { expect(h(ok)).toEqual([]); expect(h(null)).toEqual([]); expect(h({ verbunden: false, offen: [] })).toEqual([]); });
  it('meldet Dateien, die jemand ansehen muss', () => {
    expect(h({ ...ok, offen: [{ id: 'z', name: 'RE A.pdf', fehler: 'nicht erkannt' }] })[0]).toMatchObject({ onedrive_id: 'z', text: expect.stringContaining('RE A.pdf') });
  });
  it('meldet Stillstand erst nach 3 Stunden, eine abgelaufene Anmeldung sofort', () => {
    expect(h({ ...ok, fehler: 'OneDrive antwortet mit Fehler 503' })).toEqual([]);
    expect(h({ ...ok, letzter_lauf: '2026-12-24T08:00:00Z' })[0].text).toContain('steht');
    expect(h({ ...ok, fehler: 'OneDrive-Anmeldung abgelaufen, bitte neu verbinden' })[0].text).toContain('abgelaufen');
  });
});
