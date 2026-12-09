// Rechnungen für die Gewerke-Übersicht: Auswahl, Stand, Eigenleistungs-Ende, Zeitachse, Fristen.
// Alle Datumswerte sind ISO-Texte (YYYY-MM-DD) und werden in UTC gerechnet.

export const AUSWAHL_BEREICHE = ['Rohbau', 'Ausbau', 'Technik', 'Ausstattung'];
const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const TAG = 86_400_000;
const EPS = 1e-6;

const ms = (iso) => Date.parse(`${iso}T00:00:00Z`);
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const plus = (d, n) => iso(ms(d) + n * TAG);
export const tageBis = (datum, heute) => Math.round((ms(datum) - ms(heute)) / TAG);

/** Gewerke für Auswahllisten (Fotos, Tagebuch, Grundriss, Eingang); bereits zugeordnete bleiben sichtbar. */
export function auswahlGewerke(gewerke, behalten = []) {
  const halte = new Set(behalten.filter(Boolean));
  const rang = (g) => { const i = AUSWAHL_BEREICHE.indexOf(g.bereich); return i < 0 ? 99 : i; };
  return gewerke
    .filter((g) => AUSWAHL_BEREICHE.includes(g.bereich) || halte.has(g.id))
    .sort((a, b) => rang(a) - rang(b) || (a.sortierung ?? 0) - (b.sortierung ?? 0) || a.name.localeCompare(b.name, 'de'));
}

/** Stand eines Gewerks; erste zutreffende Regel gewinnt. `ende` = wirksames Ende (gesetzt oder errechnet). */
export function standVon(g, angebote, heute, ende = g.ende ?? null) {
  if (g.fertig_am) return 'fertig';
  if (g.start && g.start <= heute && ende && heute <= ende) return 'läuft';
  const eigene = angebote.filter((a) => a.gewerk_id === g.id);
  if (eigene.some((a) => a.status === 'beauftragt' || a.status === 'Nachtrag beauftragt')) return 'beauftragt';
  if (g.eigenleistung) return 'Eigenleistung';
  if (eigene.some((a) => a.status !== 'abgelehnt')) return 'Angebote da';
  return 'offen';
}

/**
 * Ende der Eigenleistungs-Gewerke aus Aufwand und Wochenstunden aller Personen.
 * Tag für Tag: die Tagesleistung (Summe Wochenstunden / 7) wird gleichmäßig auf alle gerade laufenden Gewerke verteilt.
 * Ein gesetztes Ende hat Vorrang; dann wird gemeldet, wie viele Stunden bis dahin fehlen.
 */
export function eigenleistungEnden(gewerke, personen) {
  const proTag = personen.reduce((s, p) => s + (Number(p.stunden_pro_woche) || 0), 0) / 7;
  const liste = gewerke
    // „enthalten“ zählt im anderen Gewerk; eine fertige Eigenleistung arbeitet nur bis zum Fertig-Tag mit.
    .filter((g) => g.eigenleistung && g.start && Number(g.aufwand_stunden) > 0 && g.status !== 'enthalten')
    .map((g) => ({ id: g.id, start: g.start, ende: g.fertig_am ? (g.ende && g.ende < g.fertig_am ? g.ende : g.fertig_am) : g.ende ?? null,
      erledigt: !!g.fertig_am, rest: Number(g.aufwand_stunden), fertig: null }));
  const ergebnis = new Map();
  if (liste.length) {
    const offen = (x, d) => x.rest > EPS && (x.ende === null || d <= x.ende);
    const grenze = plus(liste.reduce((m, x) => (x.start < m ? x.start : m), liste[0].start), 3 * 366);
    let d = liste.reduce((m, x) => (x.start < m ? x.start : m), liste[0].start);
    while (proTag > 0 && d <= grenze && liste.some((x) => offen(x, d))) {
      const aktiv = liste.filter((x) => x.start <= d && offen(x, d));
      for (const x of aktiv) {
        x.rest -= proTag / aktiv.length;
        if (x.rest <= EPS && x.fertig === null) { x.rest = 0; x.fertig = d; }
      }
      d = plus(d, 1);
    }
    for (const x of liste) {
      if (x.erledigt) ergebnis.set(x.id, { ende: x.ende, errechnet: false, fehlen: 0 });
      else if (x.ende !== null) ergebnis.set(x.id, { ende: x.ende, errechnet: false, fehlen: Math.round(x.rest) });
      else ergebnis.set(x.id, { ende: x.fertig, errechnet: true, fehlen: x.fertig ? 0 : Math.round(x.rest) });
    }
  }
  return ergebnis;
}

export const wirksamesEnde = (g, el) => g.ende ?? el.get(g.id)?.ende ?? null;

/** Monatsachse vom aktuellen (oder früheren Start-)Monat bis zum spätesten Ende, mindestens 6 Monate. */
export function achse(spannen, heute) {
  const monat = (d) => d.slice(0, 7);
  let von = monat(heute);
  let bis = von;
  for (const s of spannen) {
    if (s.start && monat(s.start) < von) von = monat(s.start);
    for (const d of [s.start, s.ende]) if (d && monat(d) > bis) bis = monat(d);
  }
  const monate = [];
  let [j, m] = von.split('-').map(Number);
  while (monate.length < 6 || `${j}-${String(m).padStart(2, '0')}` <= bis) {
    monate.push({ key: `${j}-${String(m).padStart(2, '0')}`, label: MONATE[m - 1], jahr: j });
    if (++m > 12) { m = 1; j++; }
  }
  const start = `${von}-01`;
  const ende = `${j}-${String(m).padStart(2, '0')}-01`;
  return { von: start, monate, tage: tageBis(ende, start) };
}

/** Lage eines Balkens [von, bis] (bis einschließlich) in Prozent der Achse. */
export function lage(von, bis, a) {
  const klemme = (v) => Math.min(100, Math.max(0, v));
  const links = klemme((tageBis(von, a.von) / a.tage) * 100);
  const rechts = klemme(((tageBis(bis, a.von) + 1) / a.tage) * 100);
  return { links, breite: Math.max(0, rechts - links) };
}

/** Offene Fristen: überfällige zuerst, dann nach Datum. */
export function fristenSortiert(fristen, heute) {
  const offen = fristen.filter((f) => !f.erledigt_am).sort((a, b) => a.datum.localeCompare(b.datum));
  const ueberfaellig = offen.filter((f) => f.datum < heute).length;
  return { offen, ueberfaellig };
}
