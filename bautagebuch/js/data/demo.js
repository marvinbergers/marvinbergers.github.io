// Beispieldaten für die Vorschau ohne Server. Rein erfunden, keine echten Hausdaten.
import { berlinDate } from '../lib/days.js';
import { plusTage } from '../lib/tagebuch.js';
export function demoSeed() {
  return {
    etagen: [{ id: 'e1', name: 'EG', sortierung: 1, plan_key: 'plaene/demo-eg.svg', plan_breite: 1000, plan_hoehe: 700, nord_grad: 0 }],
    raeume: [
      { id: 'r-bad', etage_id: 'e1', name: 'Bad', ecken: [{ id: 'a', x: 2, y: 3 }, { id: 'b', x: 38, y: 3 }, { id: 'c', x: 38, y: 46 }, { id: 'd', x: 2, y: 46 }] },
      { id: 'r-kue', etage_id: 'e1', name: 'Küche', ecken: [{ id: 'a', x: 38, y: 3 }, { id: 'b', x: 98, y: 3 }, { id: 'c', x: 98, y: 46 }, { id: 'd', x: 38, y: 46 }] },
      { id: 'r-flu', etage_id: 'e1', name: 'Flur', ecken: [{ id: 'a', x: 2, y: 46 }, { id: 'b', x: 38, y: 46 }, { id: 'c', x: 38, y: 97 }, { id: 'd', x: 2, y: 97 }] },
      { id: 'r-woh', etage_id: 'e1', name: 'Wohnen', ecken: [{ id: 'a', x: 38, y: 46 }, { id: 'b', x: 98, y: 46 }, { id: 'c', x: 98, y: 97 }, { id: 'd', x: 38, y: 97 }] },
    ],
    personen: [{ id: 'pa', name: 'Person A', ist_nutzer: true, nutzer_id: 'u1', stunden_pro_woche: 15 }, { id: 'pb', name: 'Person B', ist_nutzer: true, stunden_pro_woche: 15 }],
    firmen: [{ id: 'fm', name: 'Elektro Muster GmbH', gewerk_id: 'k9' }],
    ...demoTagebuch(berlinDate(new Date())),
    ...demoKosten(berlinDate(new Date())),
  };
}

/** Ein paar erfundene Tagebuch-Tage rund um heute. */
function demoTagebuch(heute) {
  const t = (id, n, wetter) => ({ id, datum: plusTage(heute, n), wetter: { text: wetter }, wetter_manuell: false });
  return {
    tage: [t('t1', 0, 'Bedeckt, 4–9 °C'), t('t2', -2, 'Regen, 3–7 °C'), t('t3', -6, 'Sonnig, 1–8 °C'), t('t4', -30, 'Nebel, 0–5 °C')],
    tag_abschnitte: [
      { tag_id: 't1', typ: 'arbeiten', text: 'Leitungen im Bad gezogen, Dosen gesetzt.', gewerk_id: 'k9', erstellt_von: 'u1' },
      { tag_id: 't1', typ: 'lieferungen', text: 'Gipskarton für das OG geliefert.', gewerk_id: 'k5', erstellt_von: 'u1' },
      { tag_id: 't2', typ: 'probleme', text: 'Abfluss in der Küche sitzt 10 cm zu weit links – mit Installateur abgesprochen, wird versetzt.', gewerk_id: 'k20', erstellt_von: 'u1' },
      { tag_id: 't2', typ: 'arbeiten', text: 'Vorwand im Bad gestellt.', gewerk_id: 'k20', erstellt_von: 'u1' },
      { tag_id: 't3', typ: 'arbeiten', text: 'Wände im Flur gespachtelt.', gewerk_id: 'k6', erstellt_von: 'u1' },
      { tag_id: 't4', typ: 'arbeiten', text: 'Bodenplatte betoniert.', gewerk_id: 'k21', erstellt_von: 'u1' },
    ],
    anwesenheit: [
      { tag_id: 't1', person_id: 'pa', stunden: 8, gewerk_id: 'k9' }, { tag_id: 't1', firma_id: 'fm', stunden: 6, gewerk_id: 'k9' },
      { tag_id: 't2', person_id: 'pa', stunden: 4, gewerk_id: 'k20' }, { tag_id: 't2', person_id: 'pb', stunden: 4 },
      { tag_id: 't3', person_id: 'pb', stunden: 8, gewerk_id: 'k6' },
    ],
  };
}

/** Erfundene Kostenzahlen für die Vorschau. */
function demoKosten(heute) {
  const g = (id, bereich, name, budget, extra = {}) => ({ id, bereich, name, budget, zur_verpflichtung: false, ...extra });
  // Zeitraum in Monaten ab dem aktuellen Monat (0 = dieser Monat), damit der Balkenplan immer „lebt“.
  const monat = (n, ende = false) => { const [j, m] = heute.split('-').map(Number); return new Date(Date.UTC(j, m - 1 + n + (ende ? 1 : 0), ende ? 0 : 1)).toISOString().slice(0, 10); };
  const z = (von, bis = von) => ({ start: monat(von), ende: monat(bis, true) });
  const E = { name_eltern: 'Eltern', budget_gesamt: 300000, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 150000,
    zuschuss_moeglich: 30000, verpflichtung_pruefen: ['kb4'] };
  return {
    erlaubte_nutzer: [{ email: 'demo@example.org', kosten: 'bearbeiten' }],
    kosten_einstellungen: Object.entries(E).map(([schluessel, wert]) => ({ schluessel, wert })),
    kosten_gewerke: [
      g('k1', 'Rohbau', 'Erdarbeiten', 12000, { din276: '310', ...z(-1), fertig_am: plusTage(heute, -5) }),
      g('k2', 'Rohbau', 'Holzbau', 35000, { din276: '330', ...z(1, 2) }),
      g('k3', 'Rohbau', 'Dach', 10000, { din276: '360', ...z(2) }),
      g('k4', 'Ausbau', 'Fenster', 34000, { din276: '330', ...z(2) }),
      g('k5', 'Ausbau', 'Trockenbau', 22000, { zur_verpflichtung: true, din276: '340', ...z(5, 6) }),
      g('k6', 'Ausbau', 'Maler', 0, { din276: '340', eigenleistung: true, start: monat(8), aufwand_stunden: 90 }),
      g('k7', 'Ausbau', 'Bad', 25000, { zur_verpflichtung: true, din276: '410', ...z(7, 8) }),
      g('k8', 'Technik', 'Wärmepumpe', 35000, { din276: '420', ...z(4) }),
      g('k9', 'Technik', 'Elektro', 6000, { din276: '440', eigenleistung: true, start: monat(3), aufwand_stunden: 160 }),
      g('k10', 'Ausstattung', 'Küche', 25000, { din276: '610', ...z(9) }),
      g('k11', 'Nebenkosten', 'Architekt', 7000, { din276: '730' }),
      g('k12', 'Nebenkosten', 'Statik', 6000, { din276: '740' }),
      g('k13', 'Erwerb', 'Notar und Grundbuch', 5500, { din276: '120' }),
      g('k20', 'Technik', 'Heizung und Sanitär', 0, { din276: '420', eigenleistung: true, start: monat(3), aufwand_stunden: 200 }),
      g('k21', 'Rohbau', 'Bodenplatte', 0, { din276: '320', start: monat(0), ende: plusTage(heute, 14) }),
      g('k22', 'Ausbau', 'Fliesen', 0, { din276: '350', ...z(7, 8) }),
      g('k23', 'Rohbau', 'Dachrinnen', 0, { din276: '360', status: 'enthalten', enthalten_in: 'k3', ...z(2) }),
    ],
    kosten_fristen: [
      { id: 'kf1', gewerk_id: 'k2', datum: plusTage(heute, 6), text: 'beauftragen' },
      { id: 'kf2', gewerk_id: 'k4', datum: plusTage(heute, -3), text: 'Maße freigeben' },
      { id: 'kf3', gewerk_id: 'k1', datum: plusTage(heute, -40), text: 'Angebote einholen', erledigt_am: plusTage(heute, -42) },
      { id: 'kf4', gewerk_id: 'k10', datum: plusTage(heute, 150), text: 'bestellen' },
      { id: 'kf5', gewerk_id: 'k8', datum: plusTage(heute, 45), text: 'Förderantrag stellen' },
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
