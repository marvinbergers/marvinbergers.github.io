import { describe, it, expect } from 'vitest';
import { ARTEN, wocheVon, verschiebeWoche, tagesKarten, nachMonat, monatKurz } from '../../bautagebuch/js/lib/tagebuch.js';

describe('Woche', () => {
  it('über die Jahresgrenze, Montag zuerst', () => {
    expect(wocheVon('2026-12-31')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(wocheVon('2026-12-28')[0]).toBe('2026-12-28');
    expect(wocheVon('2027-01-03')[0]).toBe('2026-12-28');
  });
  it('verschieben', () => {
    expect(verschiebeWoche('2026-12-28', 1)).toBe('2027-01-04');
    expect(verschiebeWoche('2026-12-28', -1)).toBe('2026-12-21');
  });
});

describe('tagesKarten', () => {
  const gewerke = [{ id: 'g1', name: 'Elektro' }, { id: 'g2', name: 'Sanitär' }];
  const tage = [{ id: 't1', datum: '2026-12-01', wetter: { text: 'Regen' } }, { id: 't2', datum: '2026-12-03' }, { id: 't3', datum: '2026-11-30' }];
  const abschnitte = [
    { tag_id: 't1', typ: 'probleme', text: 'Rohr undicht', gewerk_id: 'g2' },
    { tag_id: 't1', typ: 'arbeiten', text: 'Kabel gezogen', gewerk_id: 'g1' },
  ];
  const anwesenheit = [{ tag_id: 't1', person_id: 'p1', stunden: 8, gewerk_id: 'g1' }, { tag_id: 't1', firma_id: 'f1', stunden: null }];
  const fotos = [{ id: 'x', tag: '2026-12-05' }, { id: 'y', tag: '2026-12-01' }];
  const k = tagesKarten({ tage, abschnitte, anwesenheit, fotos, gewerke });
  it('nur Tage mit Inhalt, neueste zuerst', () => {
    expect(k.map((x) => x.datum)).toEqual(['2026-12-05', '2026-12-01']);
  });
  it('Tag nur mit Foto', () => {
    expect(k[0]).toMatchObject({ datum: '2026-12-05', tag: null, texte: [], leute: 0, stunden: 0, problem: false, gewerke: [] });
    expect(k[0].fotos.map((f) => f.id)).toEqual(['x']);
  });
  it('Tag mit Problem und Anwesenheit', () => {
    expect(k[1]).toMatchObject({ texte: ['Kabel gezogen', 'Rohr undicht'], leute: 2, stunden: 8, problem: true, gewerke: ['Elektro', 'Sanitär'] });
    expect(k[1].tag.wetter.text).toBe('Regen');
  });
  it('nach Monat', () => {
    const m = nachMonat([...k, { datum: '2026-11-30', fotos: [] }]);
    expect(m.map((x) => [x.monat, x.titel, x.karten.length])).toEqual([['2026-12', 'Dezember 2026', 2], ['2026-11', 'November 2026', 1]]);
  });
  it('Arten', () => { expect(ARTEN.map((a) => a[0])).toEqual(['arbeiten', 'lieferungen', 'probleme']); });
});

describe('monatKurz (Monats-Pille im Kopf)', () => {
  it('kürzt lange Monatsnamen, kurze bleiben', () => {
    expect(monatKurz('2026-12')).toBe('Dez. 2026');
    expect(monatKurz('2027-09')).toBe('Sept. 2027');
    expect(monatKurz('2027-03')).toBe('März 2027');
    expect(monatKurz('2027-05')).toBe('Mai 2027');
    expect(monatKurz('2027-07')).toBe('Juli 2027');
  });
});
