// Kostenrechnung – reine Funktionen, Logik wie in der früheren Baukosten.xlsx:
// Prognose = Auftrag, sonst Angebot, sonst Budget, mindestens das bereits Abgerechnete.
// Gemeinsame Beträge werden nach Wohnfläche auf „wir“ und „eltern“ umgelegt.

export const BEREICHE = ['Rohbau', 'Ausbau', 'Technik', 'Ausstattung', 'Nebenkosten', 'Erwerb'];
export const SEITEN = ['wir', 'eltern'];
export const STATUS = ['Angebot', 'Vergleichsangebot', 'beauftragt', 'Nachtrag offen', 'Nachtrag beauftragt', 'abgelehnt'];
export const ARTEN = ['Rechnung', 'Abschlag', 'Schlussrechnung', 'Bon', 'Gutschrift'];
const TAG_MS = 86_400_000;

const zahl = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const rund = (v) => Math.round(v * 100) / 100;

/** Einstellungszeilen → Objekt mit Standardwerten. */
export function einstellungen(rows = []) {
  const e = { name_wir: 'Wir', name_eltern: 'Eltern', budget_gesamt: 0, topf_wir: 0, topf_eltern: 0, topf_erwerb: 0,
    flaeche_wir: 1, flaeche_eltern: 1, ampel_gelb: 1, ampel_rot: 1.1, verpflichtung_eltern: 0 };
  for (const r of rows) if (r?.schluessel in e) e[r.schluessel] = typeof e[r.schluessel] === 'number' ? zahl(r.wert) : `${r.wert ?? ''}`;
  return e;
}

/** Anteil „wir“ an gemeinsamen Kosten. */
export function anteilWir(e) {
  const s = zahl(e.flaeche_wir) + zahl(e.flaeche_eltern);
  return s > 0 ? zahl(e.flaeche_wir) / s : 0.5;
}

/** Betrag einer Partei auf die beiden Seiten verteilen. */
export function umlage(betrag, partei, a) {
  if (partei === 'wir') return { wir: betrag, eltern: 0 };
  if (partei === 'eltern') return { wir: 0, eltern: betrag };
  return { wir: betrag * a, eltern: betrag * (1 - a) };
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

const leer = () => ({ budget: 0, ist: 0, bezahlt: 0, vergeben: 0, angebote: 0, nachtrag: 0, abzug: 0, anzahlAngebote: 0 });

/** Zahlen je Gewerk und Seite. abzug = probeweise Ersparnis aus dem Was-wäre-wenn-Modus. */
export function gewerkZahlen(gewerke, angebote, belege, e, abzuege = {}) {
  const a = anteilWir(e);
  const z = new Map(gewerke.map((g) => [g.id, { wir: leer(), eltern: leer() }]));
  const add = (gid, feld, betrag, partei) => {
    const s = z.get(gid); if (!s) return;
    const u = umlage(betrag, partei, a);
    s.wir[feld] += u.wir; s.eltern[feld] += u.eltern;
  };
  for (const g of gewerke) {
    add(g.id, 'budget', zahl(g.budget_wir), 'wir');
    add(g.id, 'budget', zahl(g.budget_eltern), 'eltern');
    add(g.id, 'budget', zahl(g.budget_gemeinsam), 'gemeinsam');
    for (const ab of abzuege[g.id] ?? []) add(g.id, 'abzug', zahl(ab.betrag), ab.partei);
  }
  for (const an of angebote) {
    if (an.status === 'beauftragt' || an.status === 'Nachtrag beauftragt') add(an.gewerk_id, 'vergeben', zahl(an.betrag), an.partei);
    else if (an.status === 'Angebot') { add(an.gewerk_id, 'angebote', zahl(an.betrag), an.partei); }
    else if (an.status === 'Nachtrag offen') add(an.gewerk_id, 'nachtrag', zahl(an.betrag), an.partei);
    if (an.status === 'Angebot' || an.status === 'Vergleichsangebot') { const s = z.get(an.gewerk_id); if (s) { s.wir.anzahlAngebote++; } }
  }
  for (const b of belege) {
    const v = belegBetrag(b);
    add(b.gewerk_id, 'ist', v, b.partei);
    if (b.bezahlt_am) add(b.gewerk_id, 'bezahlt', v, b.partei);
  }
  return gewerke.map((g) => {
    const seiten = {};
    for (const k of SEITEN) {
      const s = z.get(g.id)[k];
      // Ein probeweiser Spartipp senkt das Budget schon selbst; bei Auftrag/Angebot senkt er die Prognose zusätzlich.
      const basis = s.vergeben > 0 ? s.vergeben + s.nachtrag - s.abzug : s.angebote > 0 ? s.angebote + s.nachtrag - s.abzug : s.budget;
      const prognose = Math.max(s.ist, basis);
      // Stufen ergeben zusammen immer die Prognose (auch bei probeweisen Spartipps oder offenen Gutschriften).
      const fest = Math.min(prognose, Math.max(s.vergeben, s.ist));
      const bez = Math.max(0, Math.min(s.bezahlt, fest));
      seiten[k] = { ...s, prognose, stufen: { bezahlt: bez, beauftragt: Math.max(0, fest - bez), geplant: Math.max(0, prognose - fest), frei: s.budget - prognose } };
    }
    const sum = (f) => seiten.wir[f] + seiten.eltern[f];
    const budget = sum('budget'); const prognose = sum('prognose');
    const stufen = Object.fromEntries(['bezahlt', 'beauftragt', 'geplant', 'frei'].map((f) => [f, seiten.wir.stufen[f] + seiten.eltern.stufen[f]]));
    return {
      id: g.id, name: g.name, bereich: g.bereich, eigenleistung: !!g.eigenleistung, gewerk: g,
      seiten, budget, prognose, ist: sum('ist'), bezahlt: sum('bezahlt'), vergeben: sum('vergeben'),
      angebote: sum('angebote'), anzahlAngebote: z.get(g.id).wir.anzahlAngebote, stufen,
      abweichung: prognose - budget, quote: budget > 0 ? prognose / budget : (prognose > 0 ? Infinity : 0), ampel: ampel(prognose, budget, e),
    };
  });
}

const summeStufen = (liste, auswahl) => {
  const s = { budget: 0, prognose: 0, ist: 0, bezahlt: 0, stufen: { bezahlt: 0, beauftragt: 0, geplant: 0, frei: 0 } };
  for (const x of liste) {
    const v = auswahl(x); if (!v) continue;
    s.budget += v.budget; s.prognose += v.prognose; s.ist += v.ist; s.bezahlt += v.bezahlt;
    for (const f of ['bezahlt', 'beauftragt', 'geplant']) s.stufen[f] += v.stufen[f];
  }
  return s;
};

/** Komplette Auswertung. */
export function rechne({ gewerke = [], angebote = [], belege = [], einstellungen: eRows = [], abzuege = {} }) {
  const e = Array.isArray(eRows) ? einstellungen(eRows) : eRows;
  const gz = gewerkZahlen(gewerke, angebote, belege, e, abzuege);
  const istErwerb = (g) => g.bereich === 'Erwerb';
  const topf = (key, name, budget, werte) => {
    const s = summeStufen(gz, werte);
    const gewerkeBudget = s.budget;
    s.stufen.frei = budget - s.prognose;
    return { key, name, budget, gewerkeBudget, prognose: s.prognose, ist: s.ist, bezahlt: s.bezahlt, stufen: s.stufen,
      quote: budget > 0 ? s.prognose / budget : 0, ampel: ampel(s.prognose, budget, e) };
  };
  const seite = (k) => (g) => (istErwerb(g) ? null : { ...g.seiten[k], stufen: g.seiten[k].stufen });
  const toepfe = [
    topf('wir', e.name_wir, e.topf_wir, seite('wir')),
    topf('eltern', e.name_eltern, e.topf_eltern, seite('eltern')),
    topf('erwerb', 'Erwerb', e.topf_erwerb, (g) => (istErwerb(g) ? g : null)),
  ];
  const reserveBudget = e.budget_gesamt - e.topf_wir - e.topf_eltern - e.topf_erwerb;
  toepfe.push({ key: 'reserve', name: 'Reserve', budget: reserveBudget, gewerkeBudget: 0, prognose: 0, ist: 0, bezahlt: 0,
    stufen: { bezahlt: 0, beauftragt: 0, geplant: 0, frei: reserveBudget }, quote: 0, ampel: reserveBudget < 0 ? 'rot' : 'neutral' });

  const bereiche = BEREICHE.map((b) => {
    const s = summeStufen(gz, (g) => (g.bereich === b ? g : null));
    s.stufen.frei = s.budget - s.prognose;
    return { name: b, ...s, quote: s.budget > 0 ? s.prognose / s.budget : 0, ampel: ampel(s.prognose, s.budget, e) };
  }).filter((b) => b.budget || b.prognose);

  const alle = summeStufen(gz, (g) => g);
  const gesamt = { budget: e.budget_gesamt, gewerkeBudget: alle.budget, prognose: alle.prognose, ist: alle.ist, bezahlt: alle.bezahlt,
    frei: e.budget_gesamt - alle.prognose, quote: e.budget_gesamt > 0 ? alle.prognose / e.budget_gesamt : 0,
    ampel: ampel(alle.prognose, e.budget_gesamt, e),
    ungeprueft: belege.filter((b) => !b.geprueft).length + angebote.filter((x) => !x.geprueft).length };

  return { e, gewerke: gz, toepfe, bereiche, gesamt, verpflichtung: verpflichtung(gz, belege, e), steuer: steuer(gewerke, belege) };
}

/** Ausbauverpflichtung gegenüber den Eltern. */
export function verpflichtung(gz, belege, e) {
  const a = anteilWir(e);
  const erwerb = new Set(gz.filter((g) => g.bereich === 'Erwerb').map((g) => g.id));
  let vonUns = 0; let selbst = 0;
  for (const b of belege) {
    if (!b.bezahlt_am || erwerb.has(b.gewerk_id)) continue;
    const v = belegBetrag(b);
    if (b.bezahlt_von === 'eltern') selbst += v;
    else vonUns += umlage(v, b.partei, a).eltern;
  }
  const prognose = gz.filter((g) => g.bereich !== 'Erwerb').reduce((s, g) => s + g.seiten.eltern.prognose, 0);
  const ziel = e.verpflichtung_eltern;
  return { ziel, vonUns, selbst, prognose, erfuellt: ziel > 0 ? vonUns / ziel : 0 };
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

/** Hinweise aus den Zahlen, wichtigste zuerst. */
export function hinweise(r, { angebote = [], belege = [] }, heute) {
  const h = [];
  for (const t of r.toepfe) if (t.key !== 'reserve' && t.budget > 0 && t.stufen.frei < 0)
    h.push({ art: 'topf', prio: 1, betrag: -t.stufen.frei, text: `Topf ${t.name} ist um ${eur(-t.stufen.frei)} überplant.` });
  if (r.gesamt.budget > 0 && r.gesamt.frei < 0)
    h.push({ art: 'gesamt', prio: 0, betrag: -r.gesamt.frei, text: `Die Prognose liegt ${eur(-r.gesamt.frei)} über dem Gesamtbudget.` });
  for (const g of r.gewerke) {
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
const SPALTE = { wir: 'budget_wir', eltern: 'budget_eltern', gemeinsam: 'budget_gemeinsam' };

/**
 * Wendet eine Simulation auf die Gewerke an, ohne etwas zu speichern.
 * sim = { verschiebungen: [{ von: {gewerk_id, partei}, nach: {gewerk_id, partei}, betrag }], tipps: [{ gewerk_id, partei, betrag, titel }] }
 * Ein Tipp senkt Budget und Prognose des Gewerks um die Ersparnis.
 */
export function simuliere(gewerke, sim = {}) {
  const g = new Map(gewerke.map((x) => [x.id, { ...x }]));
  const abzuege = {};
  const aendere = (gid, partei, delta) => { const x = g.get(gid); if (x) x[SPALTE[partei]] = rund(zahl(x[SPALTE[partei]]) + delta); };
  for (const v of sim.verschiebungen ?? []) {
    const b = zahl(v.betrag); if (!b) continue;
    aendere(v.von.gewerk_id, v.von.partei, -b);
    aendere(v.nach.gewerk_id, v.nach.partei, b);
  }
  for (const t of sim.tipps ?? []) {
    const b = zahl(t.betrag); if (!b || !g.has(t.gewerk_id)) continue;
    aendere(t.gewerk_id, t.partei, -b);
    (abzuege[t.gewerk_id] ??= []).push({ partei: t.partei, betrag: b });
  }
  return { gewerke: [...g.values()], abzuege };
}

/** Die Budgetänderungen, die „übernehmen“ speichert. */
export function budgetAenderungen(vorher, nachher) {
  const alt = new Map(vorher.map((g) => [g.id, g]));
  const out = [];
  for (const n of nachher) {
    const a = alt.get(n.id); if (!a) continue;
    const patch = {};
    for (const s of Object.values(SPALTE)) if (zahl(a[s]) !== zahl(n[s])) patch[s] = n[s];
    if (Object.keys(patch).length) out.push({ id: n.id, patch });
  }
  return out;
}

/** Was die App an die Spartipps-Funktion schickt: nur Gewerke, Bereiche und Beträge (keine Firmen, Namen). */
export function spartippsAnfrage(r) {
  return {
    gesamt: { budget: r.gesamt.budget, prognose: r.gesamt.prognose, frei: r.gesamt.frei, bezahlt: r.gesamt.bezahlt },
    toepfe: r.toepfe.map((t) => ({ key: t.key, budget: t.budget, prognose: t.prognose })),
    anteil_wir: anteilWir(r.e),
    gewerke: r.gewerke.map((g) => ({ id: g.id, name: g.name, bereich: g.bereich, eigenleistung: g.eigenleistung,
      budget_wir: zahl(g.gewerk.budget_wir), budget_eltern: zahl(g.gewerk.budget_eltern), budget_gemeinsam: zahl(g.gewerk.budget_gemeinsam),
      prognose: g.prognose, ist: g.ist, vergeben: g.vergeben, angebote: g.angebote, anzahlAngebote: g.anzahlAngebote })),
  };
}

export const formatEuro = (v) => (Number.isFinite(v) ? `${Math.round(v).toLocaleString('de-DE')} €` : '–');
export { datumDe };
