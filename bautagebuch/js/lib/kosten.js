// Kostenrechnung – reine Funktionen, Logik wie in der früheren Baukosten.xlsx:
// Prognose = Auftrag, sonst Angebot, sonst Budget, mindestens das bereits Abgerechnete.
// Ein Kostenträger: ein Budget je Gewerk, keine Aufteilung auf Parteien.

export const BEREICHE = ['Rohbau', 'Ausbau', 'Technik', 'Ausstattung', 'Nebenkosten', 'Erwerb'];
export const STATUS = ['Angebot', 'Vergleichsangebot', 'beauftragt', 'Nachtrag offen', 'Nachtrag beauftragt', 'abgelehnt'];
export const ARTEN = ['Rechnung', 'Abschlag', 'Schlussrechnung', 'Bon', 'Gutschrift'];
export const NACHTRAG = ['Nachtrag offen', 'Nachtrag beauftragt'];
const TAG_MS = 86_400_000;

const zahl = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const rund = (v) => Math.round(v * 100) / 100;

const liste = (v) => {
  if (Array.isArray(v)) return v;
  if (typeof v === 'string') { try { const x = JSON.parse(v); return Array.isArray(x) ? x : []; } catch { return []; } }
  return [];
};

/** Einstellungszeilen → Objekt mit Standardwerten. */
export function einstellungen(rows = []) {
  const e = { name_eltern: 'Eltern', budget_gesamt: 0, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 0,
    zuschuss_moeglich: 0, verpflichtung_pruefen: [] };
  for (const r of rows) {
    if (!(r?.schluessel in e)) continue;
    const alt = e[r.schluessel];
    e[r.schluessel] = Array.isArray(alt) ? liste(r.wert) : typeof alt === 'number' ? zahl(r.wert) : `${r.wert ?? ''}`;
  }
  return e;
}

/** Wirksamer Belegbetrag: Gutschrift negativ, Skonto genutzt wenn rechtzeitig bezahlt. */
export function belegBetrag(b) {
  let v = zahl(b.betrag);
  if (b.betrag_skonto != null && b.skonto_bis && b.bezahlt_am && b.bezahlt_am <= b.skonto_bis) v = zahl(b.betrag_skonto);
  return b.art === 'Gutschrift' ? -Math.abs(v) : v;
}

export function ampel(prognose, budget, e) {
  if (budget <= 0) return prognose > 0 ? 'rot' : 'neutral';
  const q = prognose / budget;
  return q > e.ampel_rot ? 'rot' : q > e.ampel_gelb ? 'gelb' : 'gruen';
}

/** Zahlen je Gewerk. abzuege[gid] = [{ betrag }] = probeweise Ersparnis aus dem Was-wäre-wenn-Modus. */
export const GEWERK_STATUS = ['eingeplant', 'optional', 'enthalten'];

export function gewerkZahlen(gewerke, angebote, belege, e, abzuege = {}) {
  const z = new Map(gewerke.map((g) => [g.id, { ist: 0, bezahlt: 0, vergeben: 0, angebote: 0, nachtragOffen: 0, nachtrag: 0, anzahlAngebote: 0 }]));
  for (const an of angebote) {
    const s = z.get(an.gewerk_id); if (!s) continue;
    const v = zahl(an.betrag);
    if (an.status === 'beauftragt' || an.status === 'Nachtrag beauftragt') s.vergeben += v;
    else if (an.status === 'Angebot') s.angebote += v;
    else if (an.status === 'Nachtrag offen') s.nachtragOffen += v;
    if (NACHTRAG.includes(an.status)) s.nachtrag += v;
    if (an.status === 'Angebot' || an.status === 'Vergleichsangebot') s.anzahlAngebote++;
  }
  for (const b of belege) {
    const s = z.get(b.gewerk_id); if (!s) continue;
    const v = belegBetrag(b);
    s.ist += v;
    if (b.bezahlt_am) s.bezahlt += v;
  }
  const namen = new Map(gewerke.map((g) => [g.id, g.name]));
  // „enthalten in X“: X deckt die Leistung mit ab (Angebot und Budget von X). Die eigene Schätzung fällt weg, X bleibt unverändert.
  const enthaelt = new Map();
  for (const g of gewerke) {
    if (g.status !== 'enthalten' || !namen.has(g.enthalten_in) || g.enthalten_in === g.id) continue;
    const liste = enthaelt.get(g.enthalten_in) ?? [];
    liste.push({ id: g.id, name: g.name, budget: zahl(g.budget) });
    enthaelt.set(g.enthalten_in, liste);
  }
  return gewerke.map((g) => {
    const s = z.get(g.id);
    // Status: „optional“ (vielleicht später) und „enthalten“ (steckt in einem anderen Gewerk) zählen nicht in die Summen.
    const status = GEWERK_STATUS.includes(g.status) ? g.status : 'eingeplant';
    const drin = enthaelt.get(g.id) ?? [];
    const budget = zahl(g.budget);
    const abzug = (abzuege[g.id] ?? []).reduce((a, x) => a + zahl(x.betrag), 0);
    // Ein probeweiser Spartipp senkt das Budget schon selbst; bei Auftrag/Angebot senkt er die Prognose zusätzlich.
    const basis = s.vergeben > 0 ? s.vergeben + s.nachtragOffen - abzug : s.angebote > 0 ? s.angebote + s.nachtragOffen - abzug : budget;
    const prognose = Math.max(s.ist, basis);
    // Stufen ergeben zusammen immer die Prognose (auch bei probeweisen Spartipps oder offenen Gutschriften).
    const fest = Math.min(prognose, Math.max(s.vergeben, s.ist));
    const bez = Math.max(0, Math.min(s.bezahlt, fest));
    const stufen = { bezahlt: bez, beauftragt: Math.max(0, fest - bez), geplant: Math.max(0, prognose - fest), frei: budget - prognose };
    const gesamt = Math.max(0, prognose - budget);
    const davonNachtrag = Math.min(gesamt, s.nachtrag);
    return {
      id: g.id, name: g.name, bereich: g.bereich, eigenleistung: !!g.eigenleistung, gewerk: g,
      status, aus: status !== 'eingeplant', enthaltenIn: status === 'enthalten' ? g.enthalten_in ?? null : null,
      enthaltenInName: status === 'enthalten' ? namen.get(g.enthalten_in) ?? null : null, enthaelt: drin,
      budget, prognose, ist: s.ist, bezahlt: s.bezahlt, vergeben: s.vergeben, angebote: s.angebote, nachtrag: s.nachtrag,
      anzahlAngebote: s.anzahlAngebote, stufen,
      abweichung: prognose - budget, quote: budget > 0 ? prognose / budget : (prognose > 0 ? Infinity : 0), ampel: ampel(prognose, budget, e),
      ueber: { gesamt, davonNachtrag, echt: gesamt - davonNachtrag },
    };
  });
}

const summeStufen = (gz, passt) => {
  const s = { budget: 0, prognose: 0, ist: 0, bezahlt: 0, stufen: { bezahlt: 0, beauftragt: 0, geplant: 0, frei: 0 } };
  for (const v of gz) {
    if (!passt(v)) continue;
    s.budget += v.budget; s.prognose += v.prognose; s.ist += v.ist; s.bezahlt += v.bezahlt;
    for (const f of ['bezahlt', 'beauftragt', 'geplant']) s.stufen[f] += v.stufen[f];
  }
  return s;
};

/** Komplette Auswertung. */
export function rechne({ gewerke = [], angebote = [], belege = [], einstellungen: eRows = [], abzuege = {}, zuschuesse = [] }) {
  const e = Array.isArray(eRows) ? einstellungen(eRows) : eRows;
  const gz = gewerkZahlen(gewerke, angebote, belege, e, abzuege);

  const bereiche = BEREICHE.map((b) => {
    const s = summeStufen(gz, (g) => !g.aus && g.bereich === b);
    s.stufen.frei = s.budget - s.prognose;
    return { name: b, ...s, quote: s.budget > 0 ? s.prognose / s.budget : 0, ampel: ampel(s.prognose, s.budget, e) };
  }).filter((b) => b.budget || b.prognose);

  const alle = summeStufen(gz, (g) => !g.aus);
  const opt = gz.filter((g) => g.status === 'optional');
  const budget = e.budget_gesamt;
  const offen = budget - alle.prognose;
  alle.stufen.frei = offen;
  const gesamt = { budget, gewerkeBudget: alle.budget, prognose: alle.prognose, ist: alle.ist, bezahlt: alle.bezahlt, stufen: alle.stufen,
    offen, reserve: budget - alle.budget, quote: budget > 0 ? alle.prognose / budget : 0, ampel: ampel(alle.prognose, budget, e),
    ungeprueft: belege.filter((b) => !b.geprueft).length + angebote.filter((x) => !x.geprueft).length,
    optional: { anzahl: opt.length, betrag: opt.reduce((s, g) => s + g.prognose, 0) } };

  const erhalten = zuschuesse.reduce((s, x) => s + zahl(x.betrag), 0);
  const moeglich = e.zuschuss_moeglich;
  const finanzierung = { eigen: budget, moeglich, erhalten, deckt: offen < 0 ? Math.min(-offen, Math.max(moeglich, erhalten)) : 0 };
  // „Möglich“ ist der ganze Zuschuss; schon Erhaltenes ist ein Teil davon und deckt die Lücke genauso.

  return { e, gewerke: gz, bereiche, gesamt, finanzierung, verpflichtung: verpflichtung(gz, belege, e), steuer: steuer(gewerke, belege) };
}

/** Zählt ein Beleg zur Ausbauverpflichtung? Haken am Beleg, sonst Vorgabe des Gewerks. */
export const zaehltZurVerpflichtung = (b, gewerk) => (b.zur_verpflichtung ?? gewerk?.zur_verpflichtung) === true;

/** Ausbauverpflichtung gegenüber den Eltern: bezahlte Belege mit Haken gegen den Zielbetrag. */
export function verpflichtung(gz, belege, e) {
  const gw = new Map(gz.map((g) => [g.id, g.gewerk]));
  let erfuellt = 0;
  for (const b of belege) if (b.bezahlt_am && zaehltZurVerpflichtung(b, gw.get(b.gewerk_id))) erfuellt += belegBetrag(b);
  const offen = new Set(e.verpflichtung_pruefen ?? []);
  const pruefen = belege.filter((b) => offen.has(b.id) && b.zur_verpflichtung == null);
  const ziel = e.verpflichtung_eltern;
  return { ziel, erfuellt, anteil: ziel > 0 ? erfuellt / ziel : 0, pruefen };
}

export function steuer(gewerke, belege) {
  const name = new Map(gewerke.map((g) => [g.id, g.name]));
  let lohn = 0; let lohnBestand = 0; let foerder = 0;
  for (const b of belege) {
    if (b.bezahlt_am && b.lohnanteil) { lohn += zahl(b.lohnanteil); if (/renovierung bestand/i.test(name.get(b.gewerk_id) ?? '')) lohnBestand += zahl(b.lohnanteil); }
    if (b.foerderfaehig) foerder += belegBetrag(b);
  }
  return { lohn, lohnBestand, foerder };
}

/** Geldabfluss: bezahlt kumuliert je Tag, danach offene Fälligkeiten als Ausblick. */
export function abfluss(belege, heute) {
  const tag = (d) => `${d}`.slice(0, 10);
  const bezahlt = belege.filter((b) => b.bezahlt_am).sort((x, y) => tag(x.bezahlt_am).localeCompare(tag(y.bezahlt_am)));
  const punkte = []; let s = 0;
  for (const b of bezahlt) {
    s += belegBetrag(b);
    const d = tag(b.bezahlt_am);
    if (punkte.length && punkte.at(-1).datum === d) punkte.at(-1).summe = rund(s); else punkte.push({ datum: d, summe: rund(s) });
  }
  const offen = belege.filter((b) => !b.bezahlt_am).map((b) => ({ datum: tag(b.faellig_am ?? b.datum ?? heute), betrag: belegBetrag(b), firma: b.firma, id: b.id }))
    .sort((x, y) => x.datum.localeCompare(y.datum));
  const ausblick = []; let t = s;
  for (const o of offen) {
    t += o.betrag;
    const d = o.datum < heute ? heute : o.datum;
    if (ausblick.length && ausblick.at(-1).datum === d) ausblick.at(-1).summe = rund(t); else ausblick.push({ datum: d, summe: rund(t) });
  }
  return { punkte, ausblick, offen };
}

const tageBis = (d, heute) => Math.round((Date.parse(d) - Date.parse(heute)) / TAG_MS);
const eur = (v) => `${Math.round(v).toLocaleString('de-DE')} €`;
const datumDe = (d) => { const [y, m, t] = `${d}`.slice(0, 10).split('-'); return `${t}.${m}.${y}`; };

/** OneDrive-Abgleich: Dateien zum Ansehen, abgelaufene Anmeldung, Stillstand. Kurze Aussetzer bleiben still. */
function onedriveHinweise(s, jetzt) {
  if (!s?.verbunden) return [];
  const h = (s.offen ?? []).map((d) => ({ art: 'onedrive', prio: 1, onedrive_id: d.id, text: `„${d.name}“ aus OneDrive ist nicht eingetragen: ${d.fehler ?? 'bitte ansehen'}.` }));
  const steht = s.letzter_lauf && jetzt - Date.parse(s.letzter_lauf) > 3 * 3_600_000;
  if (/abgelaufen/.test(s.fehler ?? '') || steht) h.push({ art: 'onedrive', prio: 1, text: `Der Abgleich mit OneDrive steht${s.fehler ? `: ${s.fehler}` : ''}.` });
  return h;
}

/** Hinweise aus den Zahlen, wichtigste zuerst. */
export function hinweise(r, { angebote = [], belege = [], onedrive = null, jetzt = Date.now() }, heute) {
  const h = onedriveHinweise(onedrive, jetzt);
  if (r.gesamt.budget > 0 && r.gesamt.offen < 0) {
    const zus = r.finanzierung?.deckt > 0 ? ` – Zuschuss könnte bis ${eur(r.finanzierung.deckt)} decken` : '';
    h.push({ art: 'gesamt', prio: 0, betrag: -r.gesamt.offen, text: `Die Prognose liegt ${eur(-r.gesamt.offen)} über dem Gesamtbudget${zus}.` });
  }
  const pruefen = r.verpflichtung?.pruefen?.length ?? 0;
  if (pruefen) h.push({ art: 'verpflichtung', prio: 3, text: `${pruefen} ${pruefen === 1 ? 'Beleg' : 'Belege'} prüfen: zählen sie zur Ausbauverpflichtung?` });
  for (const g of r.gewerke) {
    if (g.aus) {
      if (g.ist) h.push({ art: 'aus-belege', prio: 3, gewerk_id: g.id, betrag: g.ist,
        text: `${g.name} ist ${g.status === 'optional' ? 'optional' : `in ${g.enthaltenInName ?? 'einem anderen Gewerk'} enthalten`}, hat aber schon Belege (${eur(g.ist)}) – sie zählen nicht mit.` });
      continue;
    }
    if (g.ampel === 'rot' || g.ampel === 'gelb') {
      if (g.budget > 0) h.push({ art: 'ueber', prio: g.ampel === 'rot' ? 2 : 4, gewerk_id: g.id, betrag: g.abweichung, text: `${g.name} liegt ${eur(g.abweichung)} über Budget (${Math.round(g.quote * 100)} %).` });
      else h.push({ art: 'ueber', prio: 3, gewerk_id: g.id, betrag: g.prognose, text: `${g.name} hat kein Budget, aber ${eur(g.prognose)} Prognose.` });
    }
    const offen = angebote.filter((a) => a.gewerk_id === g.id && (a.status === 'Angebot' || a.status === 'Vergleichsangebot'));
    if (g.vergeben === 0 && offen.length === 1 && Number(offen[0].betrag) > 5000)
      h.push({ art: 'vergleich', prio: 3, gewerk_id: g.id, betrag: Number(offen[0].betrag), text: `${g.name}: nur ein Angebot (${eur(offen[0].betrag)}) – Vergleichsangebot einholen.` });
    if (g.vergeben === 0 && g.angebote === 0 && g.ist === 0 && g.budget >= 10000)
      h.push({ art: 'beweglich', prio: 5, gewerk_id: g.id, betrag: g.budget, text: `${g.name}: ${eur(g.budget)} Budget, noch kein Angebot – noch beweglich.` });
    if (g.eigenleistung && g.budget === 0)
      h.push({ art: 'material', prio: 6, gewerk_id: g.id, text: `${g.name} (Eigenleistung) hat noch kein Materialbudget.` });
  }
  for (const b of belege) {
    if (b.bezahlt_am) continue;
    if (b.skonto_bis && b.betrag_skonto != null) {
      const t = tageBis(b.skonto_bis, heute);
      if (t >= 0 && t <= 14) h.push({ art: 'skonto', prio: 1, beleg_id: b.id, betrag: Number(b.betrag) - Number(b.betrag_skonto),
        text: `Skonto ${eur(Number(b.betrag) - Number(b.betrag_skonto))} bei ${b.firma || 'Rechnung'} – bis ${datumDe(b.skonto_bis)} bezahlen.` });
    }
    if (b.faellig_am) {
      const t = tageBis(b.faellig_am, heute);
      if (t < 0) h.push({ art: 'faellig', prio: 0, beleg_id: b.id, betrag: belegBetrag(b), text: `${b.firma || 'Rechnung'} (${eur(belegBetrag(b))}) ist seit ${datumDe(b.faellig_am)} überfällig.` });
      else if (t <= 14) h.push({ art: 'faellig', prio: 2, beleg_id: b.id, betrag: belegBetrag(b), text: `${b.firma || 'Rechnung'} (${eur(belegBetrag(b))}) ist am ${datumDe(b.faellig_am)} fällig.` });
    }
  }
  if (r.gesamt.ungeprueft) h.push({ art: 'ungeprueft', prio: 3, text: `${r.gesamt.ungeprueft} Einträge der Ablage sind noch ungeprüft.` });
  return h.sort((x, y) => x.prio - y.prio || (y.betrag ?? 0) - (x.betrag ?? 0));
}

// ---- Was-wäre-wenn ----

/**
 * Wendet eine Simulation auf die Gewerke an, ohne etwas zu speichern.
 * sim = { verschiebungen: [{ von: gewerk_id, nach: gewerk_id, betrag }], tipps: [{ gewerk_id, betrag, titel }] }
 * Ein Tipp senkt Budget und Prognose des Gewerks um die Ersparnis.
 */
export function simuliere(gewerke, sim = {}) {
  const g = new Map(gewerke.map((x) => [x.id, { ...x }]));
  const abzuege = {};
  const aendere = (gid, delta) => { const x = g.get(gid); if (x) x.budget = rund(zahl(x.budget) + delta); };
  for (const v of sim.verschiebungen ?? []) {
    const b = zahl(v.betrag); if (!b) continue;
    aendere(v.von, -b);
    aendere(v.nach, b);
  }
  for (const t of sim.tipps ?? []) {
    const b = zahl(t.betrag); if (!b || !g.has(t.gewerk_id)) continue;
    aendere(t.gewerk_id, -b);
    (abzuege[t.gewerk_id] ??= []).push({ betrag: b });
  }
  return { gewerke: [...g.values()], abzuege };
}

/** Die Budgetänderungen, die „übernehmen“ speichert. */
export function budgetAenderungen(vorher, nachher) {
  const alt = new Map(vorher.map((g) => [g.id, g]));
  const out = [];
  for (const n of nachher) {
    const a = alt.get(n.id); if (!a) continue;
    if (zahl(a.budget) !== zahl(n.budget)) out.push({ id: n.id, patch: { budget: n.budget } });
  }
  return out;
}

/** Was die App an die Spartipps-Funktion schickt: nur Gewerke, Bereiche und Beträge (keine Firmen, Namen). */
export function spartippsAnfrage(r) {
  return {
    gesamt: { budget: r.gesamt.budget, prognose: r.gesamt.prognose, frei: r.gesamt.offen, bezahlt: r.gesamt.bezahlt },
    gewerke: r.gewerke.filter((g) => !g.aus).map((g) => ({ id: g.id, name: g.name, bereich: g.bereich, eigenleistung: g.eigenleistung, budget: g.budget,
      prognose: g.prognose, ist: g.ist, vergeben: g.vergeben, angebote: g.angebote, anzahlAngebote: g.anzahlAngebote })),
  };
}

export const formatEuro = (v) => (Number.isFinite(v) ? `${Math.round(v).toLocaleString('de-DE')} €` : '–');
export { datumDe };
