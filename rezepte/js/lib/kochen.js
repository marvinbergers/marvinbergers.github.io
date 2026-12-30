// Für den Kochmodus: Zeiten und passende Zutaten aus dem Text eines Schritts lesen.
const Z = '\\d+(?:,\\d+)?';
const ZEIT = new RegExp(`(${Z})(?:\\s*(?:[-–]|bis)\\s*(${Z}))?\\s*(Min(?:uten?|\\.)?|Std\\.?|Stunden?)(?![a-zäöü])`, 'gi');

/** „8 – 10 Min.“ → [{ minuten: 8, text: '8–10 Min.' }]; der Timer meldet sich zum frühesten Zeitpunkt. */
export function zeiten(text) {
  const da = new Map();
  for (const [, von, bis, e] of text.matchAll(ZEIT)) {
    const std = /^s/i.test(e);
    const minuten = Number(von.replace(',', '.')) * (std ? 60 : 1);
    const name = `${von}${bis ? `–${bis}` : ''} ${std ? 'Std.' : 'Min.'}`;
    if (minuten > 0 && minuten <= 1440) da.set(name, { minuten, text: name });
  }
  return [...da.values()];
}

const worte = (t) => t.match(/[a-zäöüßàâçèéêñ]+/gi) ?? [];
const stamm = (w) => { const k = w.toLowerCase(); return k.length > 4 ? k.replace(/(en|n|e|er)$/, '') : k; };
const EIGEN = /[„"“].+?[“”"]/g;
const ALLGEMEIN = new Set(['gemüs', 'gewürzmischung', 'art', 'stück']);
/** Meint das Wort im Text (t) die Zutat (z)? „Knoblauch“ und „Knoblauchzehe“, „Sahne“ und „Kochsahne“, „Tomatenhälften“ und „Kirschtomaten“. */
function meint(z, t) {
  if (Math.min(z.length, t.length) < 4 || ALLGEMEIN.has(t)) return false;
  if (z.startsWith(t) || t.startsWith(z) || z.endsWith(t)) return true;
  if (z.slice(0, 8) === t.slice(0, 8)) return true;
  for (let i = 3; i <= z.length - 5; i++) if (t.startsWith(z.slice(i))) return true;
  return false;
}
/** Zutaten, die im Schritt vorkommen. Vorräte ohne Menge (Salz) stehen ohnehin im Text. */
export function zutatenImSchritt(zutaten, text) {
  const im = worte(text).map(stamm);
  // „Hello Paprika“ ist keine Paprika, und „Tomatenpesto“ meint das Pesto, nicht die Kirschtomaten.
  const genau = new Set(zutaten.flatMap((z) => worte(z.name.replace(EIGEN, ' ')).map(stamm)));
  const frei = worte(text.replace(EIGEN, ' ')).map(stamm);
  return zutaten.filter((z) => {
    if (z.vorrat && !Object.keys(z.mengen ?? {}).length) return false;
    // Eigennamen in Anführungszeichen müssen ganz vorkommen, „Smoky“ und „Smokey“ gelten als gleich.
    const eigen = z.name.match(EIGEN)?.[0];
    if (eigen) return worte(eigen).map(stamm).every((w) => im.some((t) => t === w || (w.length > 3 && t.slice(0, 4) === w.slice(0, 4))));
    const alle = worte(z.name); const haupt = alle.filter((w) => /^[A-ZÄÖÜ]/.test(w));
    return (haupt.length ? haupt : alle).map(stamm).filter((w) => !ALLGEMEIN.has(w)).some((w) => frei.some((t) => t === w || (!genau.has(t) && meint(w, t))));
  });
}

export const uhr = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000)); const h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ''}${`${Math.floor((s % 3600) / 60)}`.padStart(h ? 2 : 1, '0')}:${`${s % 60}`.padStart(2, '0')}`;
};
