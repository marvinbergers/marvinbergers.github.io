import { describe, it, expect } from 'vitest';
import { HILFE, BEREICHE, sucheHilfe } from '../../bautagebuch/js/lib/hilfe.js';

const saetze = (t) => t.split(/(?<=[.!?])\s+/).filter((x) => x.trim()).length;

describe('Hilfetexte', () => {
  it('Bereiche in der Reihenfolge der Spec', () => {
    expect(BEREICHE.map((b) => b.titel)).toEqual(['Grundriss', 'Tagebuch', 'Eingang', 'Gewerke', 'Kosten', 'Einstellungen']);
  });
  it('jeder Bereich hat mindestens zwei Einträge, jeder Text 2–5 Sätze', () => {
    for (const b of BEREICHE) expect(HILFE.filter((h) => h.bereich === b.key).length, b.key).toBeGreaterThanOrEqual(2);
    for (const h of HILFE) {
      expect(BEREICHE.map((b) => b.key), h.titel).toContain(h.bereich);
      expect(saetze(h.text), h.titel).toBeGreaterThanOrEqual(2);
      expect(saetze(h.text), h.titel).toBeLessThanOrEqual(5);
      expect(Array.isArray(h.stichworte), h.titel).toBe(true);
    }
  });
  it('Gewerke-Hilfe erklärt Plan, Fristen, Stand und Eigenleistung', () => {
    const titel = HILFE.filter((h) => h.bereich === 'gewerke').map((h) => h.titel);
    expect(titel).toEqual(['Gewerke-Übersicht lesen', 'Fristen eintragen und abhaken', 'Stand eines Gewerks', 'Eigenleistung: Dauer aus Stunden']);
  });
  it('Titel sind eindeutig', () => {
    expect(new Set(HILFE.map((h) => h.titel)).size).toBe(HILFE.length);
  });
});

describe('sucheHilfe', () => {
  const daten = [
    { bereich: 'kosten', titel: 'Beleg erfassen', text: 'Foto der Rechnung aufnehmen. Dann speichern.', stichworte: ['Quittung'] },
    { bereich: 'eingang', titel: 'Fotos einsortieren', text: 'Fotos auswählen. Dann einer Wand zuordnen.', stichworte: [] },
    { bereich: 'grundriss', titel: 'Ändern der Etage', text: 'Oben links tippen. Etage wählen.', stichworte: [] },
  ];
  it('leere Suche zeigt alles', () => {
    expect(sucheHilfe('', daten)).toHaveLength(3);
    expect(sucheHilfe('   ', daten)).toHaveLength(3);
  });
  it('findet in Titel, Text und Stichwörtern ohne Groß-/Kleinschreibung', () => {
    expect(sucheHilfe('BELEG', daten).map((h) => h.titel)).toEqual(['Beleg erfassen']);
    expect(sucheHilfe('wand', daten).map((h) => h.titel)).toEqual(['Fotos einsortieren']);
    expect(sucheHilfe('quittung', daten).map((h) => h.titel)).toEqual(['Beleg erfassen']);
    expect(sucheHilfe('äNDERN', daten).map((h) => h.titel)).toEqual(['Ändern der Etage']);
  });
  it('mehrere Wörter: alle müssen vorkommen; Ränder egal', () => {
    expect(sucheHilfe('  foto   rechnung ', daten).map((h) => h.titel)).toEqual(['Beleg erfassen']);
    expect(sucheHilfe('foto etage', daten)).toEqual([]);
  });
  it('ohne zweites Argument sucht sie in den echten Texten', () => {
    expect(sucheHilfe('').length).toBe(HILFE.length);
  });
});

describe('Hilfetexte stimmen mit der App', () => {
  const t = (titel) => HILFE.find((h) => h.titel === titel).text;
  it('Ampel: gelb ist schon leicht über dem Budget', () => {
    expect(t('Gewerke und Ampel')).toContain('gelb leicht darüber');
    expect(t('Gewerke und Ampel')).not.toContain('knapp');
  });
  it('Papierkorb: Foto-Checklisten sind sofort weg', () => {
    expect(t('Papierkorb')).toContain('Foto-Checklisten');
    expect(t('Papierkorb')).not.toMatch(/^Alles Gelöschte/);
  });
  it('Wetter wird beim ersten Eintrag eines Tages geholt und lässt sich von Hand ändern', () => {
    expect(t('Wetter')).toContain('ersten Eintrag');
    expect(t('Wetter')).toContain('„ändern“');
  });
  it('Nachtrag-Status heißen wie in der App', () => {
    expect(t('Nachträge')).toContain('„Nachtrag offen“');
    expect(t('Nachträge')).toContain('„Nachtrag beauftragt“');
  });
  it('große Zahl: Balken mit Prognose und Budgetlinie, dritte Zahl heißt Offen', () => {
    expect(t('Die große Zahl')).not.toContain('beauftragt');
    expect(t('Die große Zahl')).toContain('Offen');
  });
  it('Eintrag landet von der Übersicht beim heutigen Tag; Anwesenheit ist eine eigene Kachel', () => {
    expect(t('Eintrag schreiben')).toContain('heutigen Tag');
    expect(t('Eintrag schreiben')).toContain('„Problem / Absprache“');
    expect(t('Anwesenheit eintragen')).toContain('Kachel „Anwesenheit“');
  });
  it('Einsortieren heißt nach dem Auswählen „Einsortieren (N)“; Verpflichtung spricht von „Bitte prüfen“', () => {
    expect(t('Fotos einsortieren')).toContain('„Einsortieren (N)“');
    expect(t('Ausbauverpflichtung')).toContain('„Bitte prüfen“');
    expect(t('Ausbauverpflichtung')).not.toContain('offene Belege');
  });
});
