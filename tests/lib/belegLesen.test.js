import { describe, it, expect, vi } from 'vitest';
import { vorbereiten, anfrage, MAX_PDF, KANTE } from '../../bautagebuch/js/lib/belegLesen.js';

const datei = (type, bytes = [1, 2, 3], size) => ({ type, name: 'x', size: size ?? bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer });

describe('Beleg-Erkennung: Datei vorbereiten', () => {
  it('PDF geht unverändert als Base64', async () => {
    expect(await vorbereiten(datei('application/pdf', [37, 80, 68, 70]))).toEqual({ typ: 'application/pdf', daten: 'JVBERg==' });
  });
  it('zu großes PDF und fremde Typen werden nicht gelesen', async () => {
    expect(await vorbereiten(datei('application/pdf', [1], MAX_PDF + 1))).toBeNull();
    expect(await vorbereiten(datei('text/plain'))).toBeNull();
    expect(await vorbereiten(null)).toBeNull();
  });
  it('Fotos werden auf höchstens 1600 px verkleinert (JPEG)', async () => {
    const encode = vi.fn(async () => datei('image/jpeg', [9, 9]));
    const deps = { decode: async () => ({ width: 4000, height: 3000 }), encode };
    const r = await vorbereiten(datei('image/heic', [1]), deps);
    expect(encode).toHaveBeenCalledWith(expect.anything(), KANTE, 1200, 0.85);
    expect(r).toEqual({ typ: 'image/jpeg', daten: 'CQk=' });
  });
  it('wenn das Verkleinern scheitert: Original, falls erlaubt', async () => {
    const deps = { decode: async () => { throw new Error('nope'); }, encode: vi.fn() };
    expect(await vorbereiten(datei('image/png', [1]), deps)).toEqual({ typ: 'image/png', daten: 'AQ==' });
    expect(await vorbereiten(datei('image/heic', [1]), deps)).toBeNull();
  });
});

describe('Beleg-Erkennung: Anfrage', () => {
  it('nimmt nur ID, Name und Bereich der Gewerke', () => {
    const a = anfrage('beleg', { typ: 'application/pdf', daten: 'AA==' }, [{ id: 'k1', name: 'Holzbau', bereich: 'Rohbau', budget: 9, notiz: 'geheim' }]);
    expect(a).toEqual({ art: 'beleg', typ: 'application/pdf', daten: 'AA==', gewerke: [{ id: 'k1', name: 'Holzbau', bereich: 'Rohbau' }] });
  });
});
