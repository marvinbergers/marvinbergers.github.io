import { readFileSync, readdirSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('Rezepte als App', () => {
  const sw = readFileSync('rezepte/sw.js', 'utf8');
  it('speichert alle Module für den Offline-Start vor', () => {
    for (const d of ['ui', 'data', 'lib', 'vendor']) for (const f of readdirSync(`rezepte/js/${d}`)) expect(sw).toContain(`'js/${d}/${f}'`);
  });
  it('beide Apps räumen nur ihre eigenen Speicher auf (gleiche Domain)', () => {
    expect(sw).toContain("k.startsWith('rezepte-v')");
    expect(readFileSync('bautagebuch/sw.js', 'utf8')).toContain("k.startsWith('bautagebuch-')");
  });
  it('gemeinsame Dateien sind gleich', () => {
    for (const f of ['lib/update.js', 'lib/sw-strategie.js', 'vendor/preact.js', 'vendor/htm.js', 'vendor/supabase.js']) expect(readFileSync(`rezepte/js/${f}`, 'utf8') === readFileSync(`bautagebuch/js/${f}`, 'utf8'), f).toBe(true);
  });
});
