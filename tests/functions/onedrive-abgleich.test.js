import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { dateiname, darfLesen, doppeltVerdacht, verschluessele, entschluessele, uebersetzeOd } from '../../supabase/functions/onedrive-abgleich/logic.ts';
import { gleicheAb, Voruebergehend } from '../../supabase/functions/onedrive-abgleich/ablauf.ts';

const bytes = (t) => new TextEncoder().encode(t);
const sha = async (b) => createHash('sha256').update(b).digest('hex');
const JETZT = new Date('2026-12-24T12:00:00Z');
const RE = { typ: 'beleg', passt: true, felder: { datum: '2026-12-20', firma: 'Muster GmbH', art: 'Rechnung', gegenstand: 'Fenster', betrag: 100 } };

function welt({ start = '2026-12-01', dateien = [], belege = [], angebote = [], zeilen = [], lies = async () => RE } = {}) {
  let nr = 0;
  const w = { od: dateien.map((d) => ({ groesse: 10, geaendert: '2026-12-24T11:00:00Z', ...d })), r2: new Map(), zeilen: [...zeilen], gelesen: [],
    t: { kosten_belege: belege, kosten_angebote: angebote } };
  for (const e of [...belege, ...angebote]) if (e.dokument_key) w.r2.set(e.dokument_key, bytes(e.inhalt ?? e.dokument_key));
  w.deps = {
    jetzt: () => JETZT, sha, start, heuteGelesen: 0,
    db: {
      dateien: async () => w.zeilen.map((z) => ({ ...z })),
      merke: async (z) => { const alt = w.zeilen.find((x) => z.id && x.id === z.id); if (alt) return Object.assign(alt, z); const n = { id: `z${++nr}`, versuche: 0, ...z }; w.zeilen.push(n); return n; },
      eintraege: async (t) => w.t[t].map((x) => ({ ...x })),
      gewerke: async () => [{ id: 'g1', name: 'Fenster', bereich: 'Rohbau' }],
      insert: async (t, row) => { const n = { id: `e${++nr}`, ...row }; w.t[t].push(n); return n; },
      erststandFertig: async () => { w.erststand = true; },
    },
    od: {
      liste: async (o) => w.od.filter((d) => d.ordner === o),
      laden: async (id) => bytes(w.od.find((d) => d.id === id).inhalt ?? id),
      hochladen: async (ordner, name, b) => {
        const da = w.od.find((d) => d.ordner === ordner && d.name === name);
        if (da) return { konflikt: true, id: da.id, name };
        const n = { id: `neu${++nr}`, ordner, name, inhalt: new TextDecoder().decode(b), groesse: b.length, geaendert: JETZT.toISOString() }; w.od.push(n); return { id: n.id, name };
      },
    },
    r2: { laden: async (k) => w.r2.get(k), put: async (k, b) => { w.r2.set(k, b); } },
    lies: async (x) => { w.gelesen.push(x.name); return lies(x); },
  };
  return w;
}
const datei = (x = {}) => ({ id: 'i1', ordner: 'rechnungen', name: '2026-12-20 RE Muster Fenster.pdf', inhalt: 'pdf-1', ...x });

describe('OneDrive → App', () => {
  it('trägt eine neue Rechnung ungeprüft mit Dokument ein, beim zweiten Lauf nicht nochmal', async () => {
    const w = welt({ dateien: [datei()] });
    await gleicheAb(w.deps); await gleicheAb(w.deps);
    expect(w.t.kosten_belege).toHaveLength(1);
    const b = w.t.kosten_belege[0];
    expect(b).toMatchObject({ firma: 'Muster GmbH', betrag: 100, geprueft: false, extern_id: 'od:i1', dokument_name: datei().name });
    expect(w.r2.has(b.dokument_key)).toBe(true);
    expect(w.gelesen).toHaveLength(1);
    expect(w.od).toHaveLength(1);
  });
  it('Angebot landet bei den Angeboten, ohne Beleg-Felder', async () => {
    const w = welt({ dateien: [datei({ ordner: 'angebote' })], lies: async () => ({ typ: 'angebot', passt: true, felder: { firma: 'M', betrag: 5, status: 'Angebot' } }) });
    await gleicheAb(w.deps);
    expect(w.t.kosten_angebote).toHaveLength(1); expect(w.t.kosten_belege).toHaveLength(0);
  });
  it('vom Eingang in den Ordner verschoben: kein zweiter Eintrag, auch mit neuer Kennung', async () => {
    const w = welt({ dateien: [datei({ ordner: 'eingang' })] });
    await gleicheAb(w.deps);
    w.od[0].ordner = 'rechnungen'; await gleicheAb(w.deps);
    w.od[0].id = 'i-neu'; await gleicheAb(w.deps);
    expect(w.t.kosten_belege).toHaveLength(1); expect(w.gelesen).toHaveLength(1);
  });
  it('gleiche Datei liegt schon als App-Dokument vor: nur verknüpfen', async () => {
    const w = welt({ dateien: [datei()], belege: [{ id: 'b1', dokument_key: 'belege/a', inhalt: 'pdf-1', firma: 'X', betrag: 1 }], zeilen: [{ id: 'z', dokument_key: 'belege/a', stand: 'bestand', versuche: 0 }] });
    await gleicheAb(w.deps); await gleicheAb(w.deps);
    expect(w.t.kosten_belege).toHaveLength(1); expect(w.gelesen).toHaveLength(0); expect(w.od).toHaveLength(1);
  });
  it('gleiche Firma und gleicher Betrag: Eintrag mit Warnung', async () => {
    const w = welt({ dateien: [datei()], belege: [{ id: 'b1', firma: 'Muster', betrag: 100, datum: '2026-12-18' }] });
    await gleicheAb(w.deps);
    expect(w.t.kosten_belege[1].notiz).toMatch(/Möglicherweise doppelt/);
  });
  it('in der App gelöschter Eintrag kommt nicht wieder', async () => {
    const w = welt({ dateien: [datei()] });
    await gleicheAb(w.deps); w.t.kosten_belege[0].geloescht_am = 'x'; await gleicheAb(w.deps);
    expect(w.t.kosten_belege).toHaveLength(1);
  });
  it('Eintrag gespeichert, Merkzeile verloren: kein zweiter Eintrag', async () => {
    const w = welt({ dateien: [datei()] });
    await gleicheAb(w.deps); w.zeilen.length = 0; w.t.kosten_belege[0].dokument_key = null; await gleicheAb(w.deps);
    expect(w.t.kosten_belege).toHaveLength(1);
  });
  it('sieht nach Rechnung aus, wird aber nicht erkannt: Hinweis statt Stille; ein Plan nicht', async () => {
    const w = welt({ dateien: [datei(), datei({ id: 'i2', name: 'Plan EG.pdf', inhalt: 'p' })], lies: async () => ({ typ: 'beleg', passt: false, felder: {} }) });
    await gleicheAb(w.deps);
    expect(w.zeilen.map((z) => z.stand).sort()).toEqual(['kein_beleg', 'pruefen']);
  });
  it('drei Fehlversuche, dann Hinweis und Ruhe', async () => {
    const w = welt({ dateien: [datei()], lies: async () => { throw new Error('kaputt'); } });
    for (let i = 0; i < 5; i++) await gleicheAb(w.deps);
    expect(w.gelesen).toHaveLength(3); expect(w.zeilen[0]).toMatchObject({ stand: 'pruefen', versuche: 3 });
  });
  it('vorübergehender Fehler zählt nicht als Versuch und wird gemeldet', async () => {
    const w = welt({ dateien: [datei()], lies: async () => { throw new Voruebergehend('Claude ausgelastet'); } });
    await expect(gleicheAb(w.deps)).rejects.toThrow('ausgelastet');
    expect(w.zeilen).toHaveLength(0);
  });
  it('höchstens 3 Dateien je Lauf; Tagesgrenze; gerade erst geänderte Dateien warten', async () => {
    const viele = Array.from({ length: 5 }, (_, i) => datei({ id: `i${i}`, inhalt: `p${i}` }));
    const w = welt({ dateien: viele }); await gleicheAb(w.deps); expect(w.gelesen).toHaveLength(3);
    const v = welt({ dateien: viele }); v.deps.heuteGelesen = 30; await gleicheAb(v.deps); expect(v.gelesen).toHaveLength(0);
    const f = welt({ dateien: [datei({ geaendert: '2026-12-24T11:59:30Z' })] }); await gleicheAb(f.deps); expect(f.gelesen).toHaveLength(0);
  });
});

describe('App → OneDrive', () => {
  const beleg = { id: 'b1', datum: '2026-12-22', firma: 'Bau/Markt', art: 'Bon', gegenstand: 'Dübel', betrag: 9, dokument_key: 'belege/x', dokument_name: 'IMG_1.JPG', inhalt: 'foto' };
  it('legt ein neues App-Dokument einmal und benannt ab und liest es nicht zurück', async () => {
    const w = welt({ belege: [beleg] });
    await gleicheAb(w.deps); await gleicheAb(w.deps);
    expect(w.od.map((d) => [d.ordner, d.name])).toEqual([['rechnungen', '2026-12-22 Bon Bau Markt Dübel.jpg']]);
    expect(w.gelesen).toHaveLength(0); expect(w.t.kosten_belege).toHaveLength(1);
  });
  it('gleicher Name, anderer Inhalt: „(2)“; gleicher Inhalt nach Abbruch: nur verknüpfen', async () => {
    const n = '2026-12-22 Bon Bau Markt Dübel.jpg';
    const w = welt({ belege: [beleg], dateien: [{ id: 'i9', ordner: 'rechnungen', name: n, inhalt: 'anders' }], zeilen: [{ id: 'z', item_id: 'i9', stand: 'bestand' }] });
    await gleicheAb(w.deps); expect(w.od[1].name).toBe('2026-12-22 Bon Bau Markt Dübel (2).jpg');
    const v = welt({ belege: [beleg], dateien: [{ id: 'i9', ordner: 'rechnungen', name: n, inhalt: 'foto' }] });
    await gleicheAb(v.deps); await gleicheAb(v.deps); expect(v.od).toHaveLength(1); expect(v.t.kosten_belege).toHaveLength(1);
  });
  it('gelöschte Einträge werden nicht abgelegt', async () => {
    const w = welt({ belege: [{ ...beleg, geloescht_am: 'x' }] }); await gleicheAb(w.deps); expect(w.od).toHaveLength(0);
  });
});

describe('Erster Lauf', () => {
  it('merkt den Bestand, liest und kopiert nichts; Eingang bleibt offen', async () => {
    const w = welt({ start: null, dateien: [datei(), datei({ id: 'e1', ordner: 'eingang', inhalt: 'e' })], belege: [{ id: 'b1', dokument_key: 'belege/a', firma: 'A', betrag: 1 }] });
    await gleicheAb(w.deps);
    expect(w.erststand).toBe(true); expect(w.gelesen).toHaveLength(0); expect(w.od).toHaveLength(2);
    expect(w.zeilen.map((z) => z.item_id ?? z.dokument_key).sort()).toEqual(['belege/a', 'i1']);
  });
});

describe('Regeln', () => {
  it('Eingang nur mit passendem Namen, Zugangsdaten und Ausweise nie', () => {
    const e = (name, ordner = 'eingang') => darfLesen({ name, ordner });
    expect(e('2026-12-20 RE Muster.pdf')).toBe(true); expect(e('2026-12-20 Angebot Muster.pdf')).toBe(true); expect(e('PRÜFEN_2026-12-07 Gebührenbescheid Kreis.pdf')).toBe(true);
    expect(e('Scan_001.pdf')).toBe(false); expect(e('2026-12-20 Arztbrief Muster.pdf')).toBe(false);
    expect(e('Scan_001.pdf', 'rechnungen')).toBe(true);
    expect(e('Rechnung Personalausweis.pdf', 'rechnungen')).toBe(false); expect(e('Rechnung Login.pdf')).toBe(false);
    expect(e('Kosten.xlsx', 'rechnungen')).toBe(false);
  });
  it('Dateinamen ohne verbotene Zeichen', () => {
    expect(dateiname('kosten_belege', { datum: '2026-01-02', art: 'Schlussrechnung', firma: 'A: B?', gegenstand: 'x*y', dokument_name: 'a.PDF' })).toBe('2026-01-02 RE A B x y.pdf');
    expect(dateiname('kosten_angebote', { firma: 'C', dokument_name: 'a.pdf' })).toBe('Angebot C.pdf');
  });
  it('Doppelt-Verdacht nur bei gleichem Betrag und ähnlicher Firma', () => {
    const alt = [{ firma: 'Kreis Kleve', betrag: 567, datum: '2026-12-07' }];
    expect(doppeltVerdacht({ firma: 'Kreisverwaltung Kleve', betrag: 567 }, alt)).toBeTruthy();
    expect(doppeltVerdacht({ firma: 'Kreis Kleve', betrag: 568 }, alt)).toBeFalsy();
    expect(doppeltVerdacht({ firma: 'Andere GmbH', betrag: 567 }, alt)).toBeFalsy();
  });
  it('Anmeldeschlüssel: verschlüsselt und nur mit richtigem Schlüssel lesbar', async () => {
    const k = Buffer.alloc(32, 7).toString('base64');
    const c = await verschluessele('geheim', k);
    expect(c).not.toContain('geheim'); expect(await entschluessele(c, k)).toBe('geheim');
    await expect(entschluessele(c, Buffer.alloc(32, 8).toString('base64'))).rejects.toThrow();
  });
  it('Antwort prüfen: ohne Betrag kein Eintrag, Status nur bei Angeboten', () => {
    expect(uebersetzeOd({ gehoert_zum_bau: true, dokument: 'rechnung', firma: 'A', betrag: null }, {}).passt).toBe(false);
    expect(uebersetzeOd({ gehoert_zum_bau: false, dokument: 'rechnung', firma: 'A', betrag: 3 }, {}).passt).toBe(false);
    expect(uebersetzeOd({ gehoert_zum_bau: true, dokument: 'nachtrag', firma: 'A', betrag: 3 }, {})).toMatchObject({ passt: true, typ: 'angebot', felder: { status: 'Nachtrag offen' } });
  });
});
