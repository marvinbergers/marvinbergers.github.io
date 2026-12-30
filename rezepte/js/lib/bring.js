// Einkauf für Bring: Zutaten mehrerer Rezepte zusammenzählen und den Import-Link bauen.
import { bringZeile, menge, zeile } from './zutaten.js';

const MASS = { mg: ['g', 0.001], g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000], Stück: ['', 1] };
const paar = (m) => (Array.isArray(m) ? m : [m, m]);
// „Zwiebel“ und „Zwiebeln“ sind dasselbe.
const gleich = (name) => name.toLowerCase().replace(/\s+/g, ' ').trim().replace(/n$/, '');

/**
 * wahl: [{ rezept, portionen }] → [{ id, text, bring, vorrat, aus: [Titel] }]; bring ist die Zeile in Brings Schreibweise.
 * Gleicher Name und gleiche Einheit werden addiert (g/kg, ml/l), alles andere bleibt getrennt.
 */
export function einkauf(wahl) {
  const posten = new Map();
  for (const { rezept, portionen } of wahl) for (const z of rezept.zutaten) {
    const roh = menge(z, portionen);
    const [einheit, faktor] = MASS[z.einheit] ?? [z.einheit ?? '', 1];
    const m = roh == null ? null : paar(roh).map((x) => x * faktor);
    const id = [!!z.vorrat, gleich(z.name), m ? einheit : 'ohne'].join('|');
    const da = posten.get(id);
    if (!da) posten.set(id, { id, name: z.name, einheit: m ? einheit : '', vorrat: !!z.vorrat, m, einzeln: { ...z, portionen }, aus: [rezept.titel] });
    else {
      if (m) da.m = da.m.map((x, i) => x + m[i]);
      if (z.name.length > da.name.length) da.name = z.name; // Mehrzahl
      da.einzeln = null;
      if (!da.aus.includes(rezept.titel)) da.aus.push(rezept.titel);
    }
  }
  return [...posten.values()].map(({ id, name, einheit, vorrat, m, einzeln, aus }) => {
    // Was nur einmal vorkommt, bleibt wie im Rezept („1 l“ statt „1000 ml“).
    const z = einzeln ?? { name, einheit, portionen: 1, mengen: m ? { 1: m[0] === m[1] ? m[0] : m } : {} };
    return { id, vorrat, aus, text: zeile(z, z.portionen), bring: bringZeile(z, z.portionen) };
  });
}

export const einkaufTitel = (wahl) => (wahl.length === 1 ? wahl[0].rezept.titel : `Einkauf für ${wahl.length} Rezepte`);
/** Bring zeigt eine Portionszahl; bei gemischten Rezepten gilt der ganze Einkauf als eins. */
export const einkaufPortionen = (wahl) => (wahl.every((w) => w.portionen === wahl[0].portionen) ? wahl[0].portionen : 1);

/** Die Mengen sind schon umgerechnet, darum gleiche Ausgangs- und Wunschmenge. */
export const bringLink = (seite, portionen) => `https://api.getbring.com/rest/bringrecipes/deeplink?${new URLSearchParams({
  url: seite, source: 'web', baseQuantity: portionen, requestedQuantity: portionen })}`;

/** Auswahl in der Adresse: „id:4,id:2“. */
export const wahlAdresse = (wahl) => `#/einkauf/${wahl.map(({ rezept, portionen }) => `${rezept.id}:${portionen}`).join(',')}`;
export const leseWahl = (text = '') => text.split(',').flatMap((t) => {
  const [id, p] = t.split(':');
  return id ? [{ id, portionen: Math.min(20, Math.max(1, Math.round(Number(p)) || 2)) }] : [];
});
