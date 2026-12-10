import { describe, it, expect } from 'vitest';
import { demoSeed } from '../../bautagebuch/js/data/demo.js';

describe('Demo-Daten', () => {
  const s = demoSeed();
  it('kennen nur noch eine Gewerke-Liste', () => {
    expect(s.gewerke).toBeUndefined();
    const ids = new Set(s.kosten_gewerke.map((g) => g.id));
    for (const t of ['tag_abschnitte', 'anwesenheit', 'firmen', 'kosten_fristen']) {
      for (const r of s[t]) if (r.gewerk_id) expect(ids.has(r.gewerk_id), `${t} → ${r.gewerk_id}`).toBe(true);
    }
  });
  it('haben Zeiträume, Fristen und Wochenstunden', () => {
    expect(s.kosten_gewerke.filter((g) => g.start).length).toBeGreaterThan(5);
    expect(s.kosten_fristen.length).toBeGreaterThanOrEqual(4);
    expect(s.kosten_fristen.some((f) => f.erledigt_am)).toBe(true);
    expect(s.personen.every((p) => p.stunden_pro_woche === 15)).toBe(true);
    expect(s.kosten_gewerke.filter((g) => g.eigenleistung).every((g) => g.aufwand_stunden > 0)).toBe(true);
  });
});
