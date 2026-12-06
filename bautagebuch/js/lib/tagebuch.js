// Tagebuch: Arten der Einträge, Wochen und die Tageskarten der Übersicht (reine Rechnungen, ohne Oberfläche).

export const ARTEN = [['arbeiten', 'Arbeiten'], ['lieferungen', 'Lieferung'], ['probleme', 'Problem / Absprache']];
export const artName = (typ) => ARTEN.find((a) => a[0] === typ)?.[1] ?? typ;

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const monatTitel = (monat) => `${MONATE[Number(monat.slice(5, 7)) - 1]} ${monat.slice(0, 4)}`;
const MONAT_KURZ = { 9: 'Sept.' };
/** Kurzform für die Monats-Pille: „Dez. 2026“; Monate bis vier Buchstaben bleiben ausgeschrieben. */
export const monatKurz = (monat) => {
  const n = Number(monat.slice(5, 7)); const name = MONATE[n - 1];
  return `${name.length <= 4 ? name : MONAT_KURZ[n] ?? `${name.slice(0, 3)}.`} ${monat.slice(0, 4)}`;
};

const alsDatum = (s) => { const [j, m, t] = s.split('-').map(Number); return new Date(Date.UTC(j, m - 1, t)); };
const alsText = (d) => d.toISOString().slice(0, 10);
export const plusTage = (s, n) => { const d = alsDatum(s); d.setUTCDate(d.getUTCDate() + n); return alsText(d); };

/** Die sieben Tage (Mo–So) der Woche, die `datum` enthält. */
export function wocheVon(datum) {
  const wt = (alsDatum(datum).getUTCDay() + 6) % 7; // Mo = 0
  const montag = plusTage(datum, -wt);
  return Array.from({ length: 7 }, (_, i) => plusTage(montag, i));
}
export const verschiebeWoche = (montag, n) => plusTage(montag, 7 * n);

const REIHENFOLGE = Object.fromEntries(ARTEN.map(([t], i) => [t, i]));

/** Eine Karte je Tag mit Eintrag, Anwesenheit oder Foto; neueste zuerst. */
export function tagesKarten({ tage = [], abschnitte = [], anwesenheit = [], fotos = [], gewerke = [] }) {
  const tagVon = new Map(tage.map((t) => [t.id, t]));
  const gName = new Map(gewerke.map((g) => [g.id, g.name]));
  const karten = new Map();
  const karte = (datum) => {
    if (!karten.has(datum)) karten.set(datum, { datum, tag: tage.find((t) => t.datum === datum) ?? null, abschnitte: [], fotos: [], leute: 0, stunden: 0, gewerke: new Set(), problem: false });
    return karten.get(datum);
  };
  for (const a of abschnitte) {
    const t = tagVon.get(a.tag_id); if (!t) continue;
    const k = karte(t.datum); k.abschnitte.push(a);
    if (a.typ === 'probleme') k.problem = true;
    if (gName.has(a.gewerk_id)) k.gewerke.add(gName.get(a.gewerk_id));
  }
  for (const a of anwesenheit) {
    const t = tagVon.get(a.tag_id); if (!t) continue;
    const k = karte(t.datum); k.leute++; k.stunden += a.stunden ?? 0;
    if (gName.has(a.gewerk_id)) k.gewerke.add(gName.get(a.gewerk_id));
  }
  for (const f of fotos) if (f.tag) karte(f.tag).fotos.push(f);
  return [...karten.values()].map(({ abschnitte: ab, gewerke: g, ...k }) => ({
    ...k,
    texte: [...ab].sort((a, b) => (REIHENFOLGE[a.typ] ?? 9) - (REIHENFOLGE[b.typ] ?? 9)).map((a) => a.text),
    gewerke: [...g].sort((a, b) => a.localeCompare(b, 'de')),
  })).sort((a, b) => b.datum.localeCompare(a.datum));
}

/** Karten nach Monat gruppiert (Reihenfolge der Karten bleibt). */
export function nachMonat(karten) {
  const gruppen = [];
  for (const k of karten) {
    const monat = k.datum.slice(0, 7);
    let g = gruppen.at(-1);
    if (g?.monat !== monat) { g = { monat, titel: monatTitel(monat), karten: [] }; gruppen.push(g); }
    g.karten.push(k);
  }
  return gruppen;
}

const KURZ = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const wochentagKurz = (datum) => KURZ[(alsDatum(datum).getUTCDay() + 6) % 7];
