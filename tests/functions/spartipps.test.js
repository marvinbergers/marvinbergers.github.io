import { describe, it, expect } from 'vitest';
import { bereinige, nachricht, uebersetze } from '../../supabase/functions/spartipps/logic.ts';

describe('Spartipps-Logik', () => {
  const body = {
    gesamt: { budget: 300000, prognose: 320000.4, frei: -20000, bezahlt: 14000 },
    gewerke: [{ id: 'uuid-1', name: 'Holzbau', bereich: 'Rohbau', budget: 20000, prognose: 58000, firma: 'Geheim GmbH', notiz: 'Adresse X', partei: 'Familie Geheim' }],
  };
  it('lässt nur erlaubte Felder durch und ersetzt IDs', () => {
    const r = bereinige(body);
    expect(r.ok).toBe(true);
    const n = nachricht(r.z);
    expect(n).not.toContain('Geheim');
    expect(n).not.toContain('Adresse');
    expect(n).not.toContain('uuid-1');
    expect(n).toContain('"kurz":"G1"');
    expect(r.z.gesamt.prognose).toBe(320000);
    expect(r.z.gewerke[0].budget).toBe(20000);
    expect(r.z.toepfe).toBeUndefined();
    expect(n).not.toContain('budget_wir');
    expect(n).not.toContain('partei');
  });
  it('lehnt leere oder zu große Anfragen ab', () => {
    expect(bereinige({}).ok).toBe(false);
    expect(bereinige({ gewerke: Array.from({ length: 81 }, (_, i) => ({ id: i })) }).ok).toBe(false);
  });
  it('übersetzt Kürzel zurück, verwirft Unbekanntes', () => {
    const t = uebersetze({ tipps: [
      { titel: 'Vergleichsangebot', begruendung: 'x', gewerk: 'G1', partei: 'gemeinsam', ersparnis: 8000 },
      { titel: 'Unbekannt', begruendung: 'y', gewerk: 'G9', partei: 'nachbar', ersparnis: -5 }] }, { G1: 'uuid-1' });
    expect(t[0]).toEqual({ titel: 'Vergleichsangebot', begruendung: 'x', gewerk_id: 'uuid-1', ersparnis: 8000 });
    expect(t[1]).toMatchObject({ gewerk_id: null, ersparnis: 0 });
    expect(t[1].partei).toBeUndefined();
  });
});
