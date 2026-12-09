import { describe, it, expect } from 'vitest';
import { auswahlGewerke, standVon, eigenleistungEnden, wirksamesEnde, achse, lage, fristenSortiert, tageBis } from '../../bautagebuch/js/lib/zeitplan.js';

const P2 = [{ id: 'a', stunden_pro_woche: 15 }, { id: 'b', stunden_pro_woche: 15 }];
const el = (id, aufwand, start, ende = null) => ({ id, eigenleistung: true, aufwand_stunden: aufwand, start, ende });

describe('auswahlGewerke', () => {
  const liste = [
    { id: 'n', bereich: 'Erwerb', name: 'Notar und Grundbuch', sortierung: 1 },
    { id: 'f', bereich: 'Rohbau', name: 'Fassade', status: 'enthalten', sortierung: 3 },
    { id: 'e', bereich: 'Technik', name: 'Elektro', sortierung: 2 },
    { id: 'b', bereich: 'Rohbau', name: 'Bodenplatte', sortierung: 1 },
  ];
  it('blendet Erwerb und Nebenkosten aus, sortiert nach Bereich', () => {
    expect(auswahlGewerke(liste).map((g) => g.id)).toEqual(['b', 'f', 'e']);
  });
  it('behält bereits zugeordnete Gewerke', () => {
    expect(auswahlGewerke(liste, ['n']).map((g) => g.id)).toContain('n');
  });
});

describe('standVon', () => {
  const heute = '2027-06-10';
  it('fertig vor allem anderen', () => expect(standVon({ fertig_am: '2027-06-01', start: '2027-06-01', ende: '2027-07-31' }, [], heute)).toBe('fertig'));
  it('läuft im Zeitraum', () => expect(standVon({ id: 'g', start: '2027-06-01', ende: '2027-07-31' }, [], heute)).toBe('läuft'));
  it('läuft auch mit errechnetem Ende', () => expect(standVon({ id: 'g', start: '2027-06-01' }, [], heute, '2027-06-20')).toBe('läuft'));
  it('beauftragt bei Nachtrag beauftragt', () => expect(standVon({ id: 'g' }, [{ gewerk_id: 'g', status: 'Nachtrag beauftragt' }], heute)).toBe('beauftragt'));
  it('Eigenleistung ohne Angebot', () => expect(standVon({ id: 'g', eigenleistung: true }, [], heute)).toBe('Eigenleistung'));
  it('nur abgelehnte Angebote → offen', () => expect(standVon({ id: 'g' }, [{ gewerk_id: 'g', status: 'abgelehnt' }], heute)).toBe('offen'));
  it('ein Angebot → Angebote da', () => expect(standVon({ id: 'g' }, [{ gewerk_id: 'g', status: 'Angebot' }, { gewerk_id: 'x', status: 'beauftragt' }], heute)).toBe('Angebote da'));
});

describe('eigenleistungEnden', () => {
  it('rechnet das Ende aus Aufwand und Wochenstunden', () => {
    expect(eigenleistungEnden([el('g', 120, '2027-03-01')], P2).get('g')).toEqual({ ende: '2027-03-28', errechnet: true, fehlen: 0 });
  });
  it('teilt die Stunden bei Überschneidung', () => {
    const m = eigenleistungEnden([el('g', 60, '2027-03-01'), el('h', 60, '2027-03-01')], P2);
    expect(m.get('g').ende).toBe('2027-03-28');
    expect(m.get('h').ende).toBe('2027-03-28');
  });
  it('gesetztes Ende gewinnt und meldet fehlende Stunden', () => {
    expect(eigenleistungEnden([el('g', 120, '2027-03-01', '2027-03-14')], P2).get('g')).toEqual({ ende: '2027-03-14', errechnet: false, fehlen: 60 });
  });
  it('ohne Wochenstunden kein Ende und keine Endlosschleife', () => {
    expect(eigenleistungEnden([el('g', 120, '2027-03-01')], [{ id: 'a', stunden_pro_woche: 0 }]).get('g')).toEqual({ ende: null, errechnet: true, fehlen: 120 });
  });
  it('fertige Eigenleistung gibt ihre Stunden ab dem Fertig-Tag frei', () => {
    const m = eigenleistungEnden([{ ...el('a', 120, '2027-03-01'), fertig_am: '2027-03-10' }, el('e', 120, '2027-03-11')], P2);
    expect(m.get('a')).toEqual({ ende: '2027-03-10', errechnet: false, fehlen: 0 });
    expect(m.get('e').ende).toBe('2027-04-07');
  });
  it('„enthalten“ teilt keine Stunden', () => {
    const m = eigenleistungEnden([{ ...el('x', 120, '2027-03-01'), status: 'enthalten' }, el('e', 120, '2027-03-01')], P2);
    expect(m.has('x')).toBe(false);
    expect(m.get('e').ende).toBe('2027-03-28');
  });
  it('ignoriert Firmen-Gewerke und solche ohne Start', () => {
    const m = eigenleistungEnden([{ id: 'f', aufwand_stunden: 10, start: '2027-03-01' }, el('o', 10, null)], P2);
    expect(m.size).toBe(0);
  });
  it('wirksamesEnde nimmt gesetztes vor errechnetem', () => {
    const m = eigenleistungEnden([el('g', 120, '2027-03-01')], P2);
    expect(wirksamesEnde({ id: 'g' }, m)).toBe('2027-03-28');
    expect(wirksamesEnde({ id: 'g', ende: '2027-04-30' }, m)).toBe('2027-04-30');
    expect(wirksamesEnde({ id: 'x' }, m)).toBe(null);
  });
});

describe('achse und lage', () => {
  const a = achse([{ start: '2027-03-01', ende: '2027-07-31' }], '2026-12-09');
  it('beginnt beim heutigen Monat und endet mit dem spätesten', () => {
    expect(a.monate.map((m) => m.label)).toEqual(['Dez', 'Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul']);
    expect(a.von).toBe('2026-12-01');
  });
  it('mindestens sechs Monate', () => expect(achse([], '2026-12-09').monate).toHaveLength(6));
  it('lage liegt im Rahmen', () => {
    const l = lage('2027-03-01', '2027-03-31', a);
    expect(l.links).toBeGreaterThan(0);
    expect(l.breite).toBeGreaterThan(0);
    expect(l.links + l.breite).toBeLessThanOrEqual(100);
  });
  it('lage beschneidet vor dem Achsenanfang', () => expect(lage('2026-01-01', '2026-12-31', a).links).toBe(0));
});

describe('fristen', () => {
  it('überfällige zuerst, erledigte raus', () => {
    const r = fristenSortiert([
      { id: '2', datum: '2026-12-15' }, { id: '1', datum: '2026-12-01' }, { id: 'x', datum: '2026-11-01', erledigt_am: '2026-11-01' },
    ], '2026-12-09');
    expect(r.offen.map((f) => f.id)).toEqual(['1', '2']);
    expect(r.ueberfaellig).toBe(1);
  });
  it('tageBis', () => {
    expect(tageBis('2026-12-15', '2026-12-09')).toBe(6);
    expect(tageBis('2026-12-01', '2026-12-09')).toBe(-8);
  });
});
