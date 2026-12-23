import { describe, it, expect } from 'vitest';
import { tastaturOffen } from '../../bautagebuch/js/lib/tastatur.js';

const feld = {}; const zu = { scale: 1, hoehe: 800, sichtHoehe: 800, feld };
describe('tastaturOffen', () => {
  it('erkennt die Tastatur am kleineren sichtbaren Bereich', () => {
    expect(tastaturOffen(zu)).toBe(false);
    expect(tastaturOffen({ ...zu, sichtHoehe: 460 })).toBe(true);
  });
  it('nicht ohne Feld, nicht beim Heranzoomen, nicht durch die Adressleiste des Browsers', () => {
    expect(tastaturOffen({ ...zu, sichtHoehe: 460, feld: null })).toBe(false);
    expect(tastaturOffen({ ...zu, sichtHoehe: 460, scale: 1.7 })).toBe(false);
    expect(tastaturOffen({ ...zu, sichtHoehe: 720 })).toBe(false);
  });
});
