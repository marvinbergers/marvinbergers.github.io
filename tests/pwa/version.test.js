import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { inhaltsHash, swLesen } from '../../tools/sw-version.mjs';

describe('Service-Worker-Version', () => {
  it.each(['bautagebuch', 'rezepte'])('%s: ändert sich mit jeder Änderung an App-Dateien (sonst kommt kein Update auf den Handys an)', (app) => {
    const { inhalt } = swLesen(readFileSync(`${app}/sw.js`, 'utf8'));
    expect(inhalt, 'App-Dateien geändert: „node tools/sw-version.mjs“ ausführen (zählt CACHE hoch)').toBe(inhaltsHash(app));
  });
});
