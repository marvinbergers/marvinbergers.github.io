// Zutatenzeilen lesen, Mengen umrechnen und anzeigen.
// Zutat: { name, einheit, vorrat, mengen: { [portionen]: Zahl | [von, bis] } }

const BRUECHE = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 };
// Schreibweise (klein) → Einheit; dazu die Mehrzahl.
const MEHRZAHL = { Dose: 'Dosen', Zehe: 'Zehen', Packung: 'Packungen', Scheibe: 'Scheiben', Prise: 'Prisen', Tasse: 'Tassen',
  Stange: 'Stangen', Flasche: 'Flaschen', Kugel: 'Kugeln', Tüte: 'Tüten', Glas: 'Gläser', Zweig: 'Zweige', Becher: 'Becher', Würfel: 'Würfel' };
const EINHEITEN = { gr: 'g', gramm: 'g', liter: 'l', stk: 'Stück', 'stk.': 'Stück', pck: 'Packung', 'pck.': 'Packung', päckchen: 'Packung', 'pkg.': 'Packung',
  esslöffel: 'EL', teelöffel: 'TL' };
for (const e of ['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l', 'EL', 'TL', 'Stück', 'Bund', 'cm', 'Handvoll', 'Msp.', ...Object.keys(MEHRZAHL)]) EINHEITEN[e.toLowerCase()] = e;
for (const [e, m] of Object.entries(MEHRZAHL)) EINHEITEN[m.toLowerCase()] = e;
const WIEGEN = new Set(['g', 'kg', 'mg', 'ml', 'cl', 'dl', 'l', 'cm']);

const B = '[¼½¾⅓⅔⅛]';
const ZAHL = `(?:\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:[.,]\\d+)*\\s?${B}|${B}|\\d+(?:[.,]\\d+)*)`;
const ZEILE = new RegExp(`^(${ZAHL})(?:\\s*[-–]\\s*(${ZAHL}))?(?![\\d/]|[.,]\\d|\\s?%)\\s*(.*)$`);
// Karten nennen Mengen für 2, 3 und 4 Personen: „270 | 360 | 500 g Spaghetti“.
const DREI = new RegExp(`^(${ZAHL})\\s*\\|\\s*(${ZAHL})\\s*\\|\\s*(${ZAHL})\\s+(.+)$`);

function zahl(t) {
  let summe = 0;
  for (const teil of t.replace(new RegExp(`(${B})`, 'g'), ' $1').trim().split(/\s+/)) {
    if (BRUECHE[teil]) summe += BRUECHE[teil];
    else if (teil.includes('/')) { const [a, b] = teil.split('/').map(Number); if (!b) return null; summe += a / b; }
    else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(teil)) summe += Number(teil.replaceAll('.', '')); // 1.000 g
    else summe += Number(teil.replace(',', '.'));
  }
  return Number.isFinite(summe) ? summe : null;
}

function trenneEinheit(t) {
  const [erstes, ...rest] = t.split(' ');
  const einheit = rest.length ? EINHEITEN[erstes.toLowerCase()] : undefined;
  return { name: einheit ? rest.join(' ') : t, einheit: einheit ?? '' };
}

/** „250 g Spaghetti“ → { name, einheit, menge }. Ohne erkennbare Menge bleibt alles im Namen. */
export function leseZeile(zeile) {
  const t = zeile.replace(/^\s*[-•*]\s+/, '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const drei = t.match(DREI);
  if (drei) {
    const w = drei.slice(1, 4).map(zahl); const { name, einheit } = trenneEinheit(drei[4]);
    if (!w.includes(null)) return { name, einheit, menge: w[0], mengen: { 2: w[0], 3: w[1], 4: w[2] } };
  }
  const m = t.match(ZEILE);
  const von = m && zahl(m[1]);
  const bis = m?.[2] ? zahl(m[2]) : null;
  if (!m || von == null || !m[3] || (m[2] && bis == null)) return { name: t, einheit: '', menge: null };
  return { ...trenneEinheit(m[3]), menge: bis != null ? [von, bis] : von };
}

/** Menge für eine Portionszahl: gedruckter Wert zuerst, sonst vom nächstliegenden gedruckten umgerechnet. */
export function menge(zutat, portionen) {
  const mengen = zutat.mengen ?? {};
  if (mengen[portionen] != null) return mengen[portionen];
  const basis = Object.keys(mengen).map(Number).sort((a, b) => Math.abs(a - portionen) - Math.abs(b - portionen))[0];
  if (!basis) return null;
  const f = (x) => (x * portionen) / basis;
  return Array.isArray(mengen[basis]) ? mengen[basis].map(f) : f(mengen[basis]);
}

const dezimal = (n, stellen) => String(Number(n.toFixed(stellen))).replace('.', ',');
function zeigeZahl(n, einheit) {
  if (WIEGEN.has(einheit)) return dezimal(n, n >= 20 ? 0 : n >= 1 ? 1 : 2);
  const ganz = Math.floor(n + 0.02);
  const bruch = Object.entries(BRUECHE).find(([, w]) => Math.abs(n - ganz - w) < 0.02);
  if (bruch) return `${ganz || ''}${bruch[0]}`;
  return dezimal(n, n < 1 ? 2 : 1);
}

/** „250 g“, „1½ EL“, „2 Dosen“ oder '' ohne Menge. */
export function zeigeMenge(zutat, portionen) {
  const m = menge(zutat, portionen);
  if (m == null) return '';
  const e = zutat.einheit ?? '';
  const [von, bis] = Array.isArray(m) ? m : [m, null];
  const einheit = (bis ?? von) > 1 ? MEHRZAHL[e] ?? e : e;
  return `${zeigeZahl(von, e)}${bis != null ? `–${zeigeZahl(bis, e)}` : ''}${einheit ? ` ${einheit}` : ''}`;
}

/** Schreibweise, die Bring richtig liest: „1,5“ statt „1½“ und „Tomaten (2 Dosen)“, denn viele Einheiten kennt es nicht. */
export function bringZeile(z, portionen) {
  const m = zeigeMenge(z, portionen).replace(new RegExp(`(\\d+)(${B})`, 'g'), (_, g, b) => dezimal(Number(g) + BRUECHE[b], 2));
  return m && MEHRZAHL[z.einheit] ? `${z.name} (${m})` : `${m} ${z.name}`.trim();
}

export const zeile = (z, portionen) => `${zeigeMenge(z, portionen)} ${z.name}`.trim();
const hatDrei = (z) => [2, 3, 4].every((p) => typeof z.mengen?.[p] === 'number');
/** Zeile fürs Formular; bei Karten mit den gedruckten Werten für 2, 3 und 4 Personen. */
const formZeile = (z, portionen) => (portionen === 2 && hatDrei(z)
  ? `${[2, 3, 4].map((p) => zeigeZahl(z.mengen[p], z.einheit ?? '')).join(' | ')} ${z.einheit ? `${z.einheit} ` : ''}${z.name}` : zeile(z, portionen));
export const mitDrei = (zutaten, portionen) => portionen === 2 && zutaten.some(hatDrei);
export const alsText = (zutaten, portionen, vorrat) => zutaten.filter((z) => !!z.vorrat === vorrat).map((z) => formZeile(z, portionen)).join('\n');

/** Text aus dem Formular → Zutaten. Unveränderte Zeilen behalten genaue Werte und alle gedruckten Portionszahlen (alt). */
export function ausText(text, portionen, vorrat, alt = [], altPortionen = portionen) {
  const rest = altPortionen === portionen ? alt.map((z) => [formZeile(z, portionen), z]) : [];
  return text.split('\n').flatMap((t) => {
    const i = rest.findIndex(([s]) => s === t.trim());
    if (i >= 0) return [{ ...rest.splice(i, 1)[0][1], vorrat }];
    const z = leseZeile(t);
    return z ? [{ name: z.name, einheit: z.einheit, vorrat, mengen: z.mengen ?? (z.menge == null ? {} : { [portionen]: z.menge }) }] : [];
  });
}

/** Ein Schritt je Zeile; eigene Nummerierung („1.“, „2)“) wird entfernt. */
export const schritteAusText = (text) => text.split('\n').map((t) => t.trim().replace(/^\d{1,2}[.)]\s+/, '')).filter(Boolean).map((t) => ({ text: t }));

/** Kartentext „300 ml [450 ml | 600 ml]“ gilt für 2 [3 | 4] Personen: nur den Wert der gewählten Portionszahl zeigen. */
export function schrittText(text, portionen) {
  const i = { 2: 0, 3: 1, 4: 2 }[portionen];
  if (i == null) return text;
  return text.replace(/([^[\]]*?)\s*\[([^[\]|]+)\|([^[\]|]+)\]/g, (ganz, davor, drei, vier) => {
    const n = drei.trim().split(/\s+/).length;
    const worte = davor.split(' ');
    if (worte.length < n) return ganz;
    const zwei = worte.splice(-n).join(' ');
    return [...worte, [zwei, drei.trim(), vier.trim()][i]].join(' ');
  });
}
