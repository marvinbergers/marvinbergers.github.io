// Kleine Änderungen, die auch ohne Netz gehen: auf den Stand anwenden, zusammenfassen, Fehler einordnen.
// Arten: bewerten, notiz, notizWeg, planen, portionen, planWeg
const ohne = (liste, id) => liste.filter((x) => x.id !== id);
const mit = (liste, zeile, gleich) => { const i = liste.findIndex(gleich); return i < 0 ? [...liste, zeile] : liste.map((x, n) => (n === i ? zeile : x)); };

/** zeile: was der Server dazu gespeichert hat; fehlt sie, gilt die Eingabe. */
export function wende(d, op, zeile) {
  const s = zeile ?? op.satz;
  switch (op.art) {
    case 'bewerten': return { ...d, bewertungen: mit(d.bewertungen, { ...d.bewertungen.find((b) => b.rezept_id === s.rezept_id && b.nutzer_id === s.nutzer_id), ...s }, (b) => b.rezept_id === s.rezept_id && b.nutzer_id === s.nutzer_id) };
    case 'notiz': return zeile || !d.notizen.some((n) => n.id === s.id) ? { ...d, notizen: mit(d.notizen, s, (n) => n.id === s.id) } : d;
    case 'notizWeg': return { ...d, notizen: ohne(d.notizen, op.id) };
    case 'planen': return zeile || !d.plan.some((p) => p.id === s.id) ? { ...d, plan: mit(d.plan, s, (p) => p.id === s.id) } : d;
    case 'portionen': return { ...d, plan: d.plan.map((p) => (p.id === op.id ? { ...p, portionen: op.portionen } : p)) };
    case 'planWeg': return { ...d, plan: ohne(d.plan, op.id) };
    default: return d;
  }
}

const SCHLUESSEL = { bewerten: (o) => o.satz.rezept_id, portionen: (o) => o.id };
const HEBT_AUF = { notizWeg: 'notiz', planWeg: 'planen' };
/** Hängt eine Änderung an. laeuft: die gerade gesendete bleibt unberührt. */
export function haengeAn(offen, op, laeuft) {
  const k = SCHLUESSEL[op.art];
  if (k) return [...offen.filter((o) => o === laeuft || o.art !== op.art || k(o) !== k(op)), op];
  const vorher = HEBT_AUF[op.art] && offen.find((o) => o !== laeuft && o.art === HEBT_AUF[op.art] && o.satz.id === op.id);
  // Ohne Netz angelegt und gleich wieder entfernt: Der Server muss nichts davon wissen.
  if (vorher) return offen.filter((o) => o !== vorher && !(o.art === 'portionen' && o.id === op.id));
  return [...offen, op];
}

/** Ein Fehlercode heißt: Der Server hat abgelehnt. Ohne Code, bei abgelaufener Anmeldung oder Überlastung später noch einmal. */
export const spaeter = (e) => !e?.code || /^(PGRST0|PGRST30|08|40|53|57)/.test(`${e.code}`);

const TABELLEN = {
  rezept_bewertungen: ['bewertungen', (a, b) => a.rezept_id === b.rezept_id && a.nutzer_id === b.nutzer_id],
  rezept_notizen: ['notizen', (a, b) => a.id === b.id], wochenplan: ['plan', (a, b) => a.id === b.id] };
/** Live-Meldung einer kleinen Tabelle einarbeiten. */
export function vomServer(d, { tabelle, art, neu, alt }) {
  const [feld, gleich] = TABELLEN[tabelle];
  return { ...d, [feld]: art === 'DELETE' ? d[feld].filter((x) => !gleich(x, alt)) : mit(d[feld], neu, (x) => gleich(x, neu)) };
}
