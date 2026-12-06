// Beispieldaten für die Vorschau ohne Server. Rein erfunden, keine echten Hausdaten.
import { berlinDate } from '../lib/days.js';
import { plusTage } from '../lib/tagebuch.js';
export function demoSeed() {
  return {
    gewerke: [
      { id: 'g1', bereich: 'Technik', name: 'Elektro', din276: '440', eigenleistung: true, sortierung: 1 },
      { id: 'g2', bereich: 'Technik', name: 'Heizung und Sanitär', din276: '420', eigenleistung: true, sortierung: 2 },
      { id: 'g3', bereich: 'Ausbau', name: 'Trockenbau', din276: '340', eigenleistung: false, sortierung: 3 },
      { id: 'g4', bereich: 'Rohbau', name: 'Bodenplatte', din276: '320', eigenleistung: false, sortierung: 4 },
      { id: 'g5', bereich: 'Ausbau', name: 'Maler', din276: '340', eigenleistung: true, sortierung: 5 },
      { id: 'g6', bereich: 'Ausbau', name: 'Fliesen', din276: '350', eigenleistung: false, sortierung: 6 },
    ],
    etagen: [{ id: 'e1', name: 'EG', sortierung: 1, plan_key: 'plaene/demo-eg.svg', plan_breite: 1000, plan_hoehe: 700, nord_grad: 0 }],
    raeume: [
      { id: 'r-bad', etage_id: 'e1', name: 'Bad', ecken: [{ id: 'a', x: 2, y: 3 }, { id: 'b', x: 38, y: 3 }, { id: 'c', x: 38, y: 46 }, { id: 'd', x: 2, y: 46 }] },
      { id: 'r-kue', etage_id: 'e1', name: 'Küche', ecken: [{ id: 'a', x: 38, y: 3 }, { id: 'b', x: 98, y: 3 }, { id: 'c', x: 98, y: 46 }, { id: 'd', x: 38, y: 46 }] },
      { id: 'r-flu', etage_id: 'e1', name: 'Flur', ecken: [{ id: 'a', x: 2, y: 46 }, { id: 'b', x: 38, y: 46 }, { id: 'c', x: 38, y: 97 }, { id: 'd', x: 2, y: 97 }] },
      { id: 'r-woh', etage_id: 'e1', name: 'Wohnen', ecken: [{ id: 'a', x: 38, y: 46 }, { id: 'b', x: 98, y: 46 }, { id: 'c', x: 98, y: 97 }, { id: 'd', x: 38, y: 97 }] },
    ],
    personen: [{ id: 'pa', name: 'Person A', ist_nutzer: true, nutzer_id: 'u1' }, { id: 'pb', name: 'Person B', ist_nutzer: true }],
    firmen: [{ id: 'fm', name: 'Elektro Muster GmbH', gewerk_id: 'g1' }],
    ...demoTagebuch(berlinDate(new Date())),
    ...demoKosten(),
  };
}

/** Ein paar erfundene Tagebuch-Tage rund um heute. */
function demoTagebuch(heute) {
  const t = (id, n, wetter) => ({ id, datum: plusTage(heute, n), wetter: { text: wetter }, wetter_manuell: false });
  return {
    tage: [t('t1', 0, 'Bedeckt, 4–9 °C'), t('t2', -2, 'Regen, 3–7 °C'), t('t3', -6, 'Sonnig, 1–8 °C'), t('t4', -30, 'Nebel, 0–5 °C')],
    tag_abschnitte: [
      { tag_id: 't1', typ: 'arbeiten', text: 'Leitungen im Bad gezogen, Dosen gesetzt.', gewerk_id: 'g1', erstellt_von: 'u1' },
      { tag_id: 't1', typ: 'lieferungen', text: 'Gipskarton für das OG geliefert.', gewerk_id: 'g3', erstellt_von: 'u1' },
      { tag_id: 't2', typ: 'probleme', text: 'Abfluss in der Küche sitzt 10 cm zu weit links – mit Installateur abgesprochen, wird versetzt.', gewerk_id: 'g2', erstellt_von: 'u1' },
      { tag_id: 't2', typ: 'arbeiten', text: 'Vorwand im Bad gestellt.', gewerk_id: 'g2', erstellt_von: 'u1' },
      { tag_id: 't3', typ: 'arbeiten', text: 'Wände im Flur gespachtelt.', gewerk_id: 'g5', erstellt_von: 'u1' },
      { tag_id: 't4', typ: 'arbeiten', text: 'Bodenplatte betoniert.', gewerk_id: 'g4', erstellt_von: 'u1' },
    ],
    anwesenheit: [
      { tag_id: 't1', person_id: 'pa', stunden: 8, gewerk_id: 'g1' }, { tag_id: 't1', firma_id: 'fm', stunden: 6, gewerk_id: 'g1' },
      { tag_id: 't2', person_id: 'pa', stunden: 4, gewerk_id: 'g2' }, { tag_id: 't2', person_id: 'pb', stunden: 4 },
      { tag_id: 't3', person_id: 'pb', stunden: 8, gewerk_id: 'g5' },
    ],
  };
}

/** Erfundene Kostenzahlen für die Vorschau. */
function demoKosten() {
  const g = (id, bereich, name, budget, extra = {}) => ({ id, bereich, name, budget, zur_verpflichtung: false, ...extra });
  const E = { name_eltern: 'Eltern', budget_gesamt: 300000, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 150000,
    zuschuss_moeglich: 30000, verpflichtung_pruefen: ['kb4'] };
  return {
    erlaubte_nutzer: [{ email: 'demo@example.org', kosten: 'bearbeiten' }],
    kosten_einstellungen: Object.entries(E).map(([schluessel, wert]) => ({ schluessel, wert })),
    kosten_gewerke: [
      g('k1', 'Rohbau', 'Erdarbeiten', 12000, { din276: '310' }),
      g('k2', 'Rohbau', 'Holzbau', 35000, { din276: '330' }),
      g('k3', 'Rohbau', 'Dach', 10000, { din276: '360' }),
      g('k4', 'Ausbau', 'Fenster', 34000, { din276: '330' }),
      g('k5', 'Ausbau', 'Trockenbau', 22000, { zur_verpflichtung: true, din276: '340' }),
      g('k6', 'Ausbau', 'Maler', 0, { din276: '340', eigenleistung: true }),
      g('k7', 'Ausbau', 'Bad', 25000, { zur_verpflichtung: true, din276: '410' }),
      g('k8', 'Technik', 'Wärmepumpe', 35000, { din276: '420' }),
      g('k9', 'Technik', 'Elektro', 6000, { din276: '440', eigenleistung: true }),
      g('k10', 'Ausstattung', 'Küche', 25000, { din276: '610' }),
      g('k11', 'Nebenkosten', 'Architekt', 7000, { din276: '730' }),
      g('k12', 'Nebenkosten', 'Statik', 6000, { din276: '740' }),
      g('k13', 'Erwerb', 'Notar und Grundbuch', 5500, { din276: '120' }),
    ],
    kosten_angebote: [
      { datum: '2026-07-31', firma: 'Holzbau Beispiel', gegenstand: 'Wände, Decken, Fassade', gewerk_id: 'k2', betrag: 58000, status: 'Angebot', geprueft: true },
      { datum: '2026-06-28', firma: 'Statik Beispiel', gegenstand: 'Tragwerksplanung', gewerk_id: 'k12', betrag: 5900, status: 'beauftragt', geprueft: true },
      { id: 'ka-nachtrag', datum: '2026-11-10', firma: 'Statik Beispiel', gegenstand: 'Zusatzstatik Gaube', gewerk_id: 'k12', betrag: 900, status: 'Nachtrag beauftragt', geprueft: true },
      { datum: '2026-11-20', firma: 'Fenster Beispiel', gegenstand: 'Fenster und Haustür', gewerk_id: 'k4', betrag: 36500, status: 'Angebot', geprueft: false },
    ],
    kosten_zuschuesse: [{ id: 'kz1', datum: '2026-11-30', betrag: 10000, notiz: 'Erste Rate' }],
    kosten_belege: [
      { id: 'kb1', datum: '2026-08-11', firma: 'Architekt Beispiel', art: 'Abschlag', gegenstand: 'Entwurf', gewerk_id: 'k11', betrag: 5300, bezahlt_am: '2026-08-20', geprueft: true },
      { id: 'kb2', datum: '2026-10-03', firma: 'Architekt Beispiel', art: 'Schlussrechnung', gegenstand: 'Bauantrag', gewerk_id: 'k11', betrag: 2900, bezahlt_am: '2026-10-10', geprueft: true },
      { id: 'kb3', datum: '2026-10-15', firma: 'Statik Beispiel', art: 'Rechnung', gegenstand: 'Konzept Tragwerk', gewerk_id: 'k12', betrag: 1800, bezahlt_am: '2026-10-25', geprueft: true, foerderfaehig: true },
      { id: 'kb4', datum: '2026-11-15', firma: 'Notar Beispiel', art: 'Rechnung', gegenstand: 'Beurkundung', gewerk_id: 'k13', betrag: 4100, bezahlt_am: '2026-11-22', geprueft: true },
      { id: 'kb6', datum: '2026-11-25', firma: 'Trockenbau Beispiel', art: 'Abschlag', gegenstand: 'Ständerwerk Anbau', gewerk_id: 'k5', betrag: 6000, bezahlt_am: '2026-11-30', geprueft: true },
      { id: 'kb5', datum: '2026-11-28', firma: 'Statik Beispiel', art: 'Rechnung', gegenstand: 'Genehmigungsstatik', gewerk_id: 'k12', betrag: 2400, angebot_id: 'ka-nachtrag', faellig_am: '2026-12-12', skonto_bis: '2026-12-05', betrag_skonto: 2352, geprueft: false },
    ],
  };
}

/** Erfundener Beispiel-Grundriss als SVG (4 Räume). */
export function demoBlobs() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700"><rect width="1000" height="700" fill="#fff"/>
<g fill="none" stroke="#333" stroke-width="10"><rect x="20" y="20" width="960" height="660"/><path d="M380 20v300M20 320h960M380 420v260M600 320v-120"/></g>
<g font-family="sans-serif" font-size="34" fill="#777"><text x="120" y="190">Bad</text><text x="640" y="190">Küche</text><text x="120" y="540">Flur</text><text x="640" y="540">Wohnen</text></g></svg>`;
  return { 'plaene/demo-eg.svg': new Blob([svg], { type: 'image/svg+xml' }) };
}
