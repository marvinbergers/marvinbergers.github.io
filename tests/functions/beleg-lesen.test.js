import { describe, it, expect } from 'vitest';
import { bereinige, inhalt, uebersetze, MAX_DATEN, SCHEMA } from '../../supabase/functions/beleg-lesen/logic.ts';

const gewerke = [{ id: 'uuid-1', name: 'Holzbau', bereich: 'Rohbau', budget: 5 }, { id: 'uuid-2', name: 'Elektro', bereich: 'Technik' }];
const body = (x = {}) => ({ art: 'beleg', typ: 'application/pdf', daten: 'JVBERi0xLjQK', gewerke, ...x });

describe('beleg-lesen: Anfrage prüfen', () => {
  it('nimmt eine gültige Anfrage an und ersetzt Gewerk-IDs', () => {
    const r = bereinige(body());
    expect(r.ok).toBe(true);
    expect(r.z.ids).toEqual({ G1: 'uuid-1', G2: 'uuid-2' });
    expect(r.z.gewerke[0]).toEqual({ kurz: 'G1', name: 'Holzbau', bereich: 'Rohbau' });
  });
  it('lehnt falsche Art, falschen Typ, leere oder zu große Daten ab', () => {
    expect(bereinige(body({ art: 'zuschuss' })).ok).toBe(false);
    expect(bereinige(body({ typ: 'text/html' })).ok).toBe(false);
    expect(bereinige(body({ daten: '' })).ok).toBe(false);
    expect(bereinige(body({ daten: 'A'.repeat(MAX_DATEN + 1) })).ok).toBe(false);
    expect(bereinige(body({ daten: 'kein base64!' })).ok).toBe(false);
    expect(bereinige(body({ gewerke: Array.from({ length: 81 }, (_, i) => ({ id: i, name: 'x' })) })).ok).toBe(false);
    expect(bereinige(null).ok).toBe(false);
  });
  it('kommt ohne Gewerke aus', () => {
    const r = bereinige(body({ gewerke: undefined }));
    expect(r.ok).toBe(true);
    expect(r.z.gewerke).toEqual([]);
  });
});

describe('beleg-lesen: Nachricht an Claude', () => {
  it('PDF als document, Text ohne IDs', () => {
    const c = inhalt(bereinige(body()).z);
    expect(c[0]).toEqual({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0xLjQK' } });
    expect(c[1].type).toBe('text');
    expect(c[1].text).toContain('G1');
    expect(c[1].text).toContain('Holzbau');
    expect(c[1].text).not.toContain('uuid-1');
  });
  it('Foto als image', () => {
    const c = inhalt(bereinige(body({ typ: 'image/jpeg', art: 'angebot' })).z);
    expect(c[0]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'JVBERi0xLjQK' } });
    expect(c[1].text).toMatch(/Angebot/);
  });
});

describe('beleg-lesen: Antwort übersetzen', () => {
  const ids = { G1: 'uuid-1' };
  it('übernimmt gültige Werte und rundet auf Cent', () => {
    expect(uebersetze({ datum: '2026-11-30', firma: ' Holz Meier GmbH ', art: 'Abschlag', gegenstand: '1. Abschlag Dachstuhl',
      gewerk: 'G1', betrag: 11900.004, lohnanteil: 4000, faellig_am: '2026-12-14', skonto_bis: '2026-12-07', betrag_skonto: 11662 }, ids, 'beleg'))
      .toEqual({ datum: '2026-11-30', firma: 'Holz Meier GmbH', art: 'Abschlag', gegenstand: '1. Abschlag Dachstuhl', gewerk_id: 'uuid-1',
        betrag: 11900, lohnanteil: 4000, faellig_am: '2026-12-14', skonto_bis: '2026-12-07', betrag_skonto: 11662 });
  });
  it('verwirft Unsinn', () => {
    expect(uebersetze({ datum: '2026-02-31', firma: '', art: 'Quittung', gewerk: 'G9', betrag: -5, lohnanteil: null, faellig_am: '14.12.2026' }, ids, 'beleg'))
      .toEqual({});
  });
  it('lässt bei Angeboten die Beleg-Felder weg', () => {
    expect(uebersetze({ firma: 'X', art: 'Rechnung', betrag: 10, faellig_am: '2026-12-14', skonto_bis: '2026-12-07', betrag_skonto: 9 }, ids, 'angebot'))
      .toEqual({ firma: 'X', betrag: 10 });
  });
  it('bereits bezahlt (Bon, Kartenzahlung): bezahlt am = Belegdatum', () => {
    expect(uebersetze({ datum: '2026-11-28', art: 'Bon', bezahlt: true }, ids, 'beleg')).toEqual({ datum: '2026-11-28', art: 'Bon', bezahlt_am: '2026-11-28' });
    expect(uebersetze({ datum: '', bezahlt: true }, ids, 'beleg')).toEqual({});
    expect(uebersetze({ datum: '2026-11-28', bezahlt: false }, ids, 'beleg')).toEqual({ datum: '2026-11-28' });
    expect(uebersetze({ datum: '2026-11-28', bezahlt: true }, ids, 'angebot')).toEqual({ datum: '2026-11-28' });
  });
  it('Schema fragt nach „bezahlt“', () => {
    expect(SCHEMA.required).toContain('bezahlt');
  });
  it('verträgt fehlende Antwort', () => {
    expect(uebersetze(null, ids, 'beleg')).toEqual({});
  });
});
