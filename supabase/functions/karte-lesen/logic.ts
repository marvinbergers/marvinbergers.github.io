// Reine Logik der Karten-Erkennung (in Node testbar): Anfrage prüfen, Nachricht bauen, Antwort prüfen.
export const MODELL = 'claude-opus-5-6';
export const MAX_DATEN = 6_000_000; // Base64-Zeichen je Foto
export const SCHLAGWORTE = ['vegetarisch', 'vegan', 'Fleisch', 'Geflügel', 'Fisch', 'Pasta', 'Reis', 'Kartoffeln', 'Suppe', 'Salat', 'Curry', 'Burger', 'Ofen', 'Wraps', 'Asiatisch'];
const PERSONEN = ['2', '3', '4'];

export type Zutat = { name: string; einheit: string; vorrat: boolean; mengen: Record<string, number> };

const text = (v: unknown, max: number) => `${v ?? ''}`.replace(/\s+/g, ' ').trim().slice(0, max);

export function bereinige(body: any): { ok: true; bilder: string[] } | { ok: false; fehler: string } {
  const b = body?.bilder;
  if (!Array.isArray(b) || b.length < 1 || b.length > 2) return { ok: false, fehler: 'ein oder zwei Fotos nötig' };
  for (const x of b) {
    if (typeof x !== 'string' || !x || !/^[A-Za-z0-9+/]+={0,2}$/.test(x)) return { ok: false, fehler: 'Foto unlesbar' };
    if (x.length > MAX_DATEN) return { ok: false, fehler: 'Foto zu groß' };
  }
  return { ok: true, bilder: b };
}

export const SYSTEM = `Du überträgst gedruckte HelloFresh-Rezeptkarten in ein Kochbuch. Du bekommst Vorder- und Rückseite einer Karte als Fotos, die Reihenfolge kann vertauscht sein; manchmal fehlt eine Seite.
Übertrage nur, was auf der Karte steht. Nichts raten, nichts ergänzen, nichts umrechnen. Was nicht lesbar ist, bleibt leer ("" bzw. null) und wird in "unsicher" genannt.

Vorderseite: Titel, Untertitel, Minuten, Kalorien, großes Foto des fertigen Gerichts. Rückseite: Zutatentabelle mit Spalten für 2, 3 und 4 Personen, Nährwerte und die nummerierten Kochschritte.
"vorderseite": Nummer des Fotos mit der Vorderseite (1 oder 2), 0 wenn keine dabei ist.
"zusammen": false, wenn die beiden Fotos erkennbar zu verschiedenen Gerichten gehören.
"titel" und "untertitel" wie gedruckt, ohne Nummer und Werbung.
"minuten_von", "minuten_bis": gedruckte Zeitspanne; bei nur einer Zahl beide gleich. "kcal": Kalorien pro Portion.
"zutaten": jede Zeile der Tabelle in gedruckter Reihenfolge. "name" ohne Sternchen, ohne Allergennummern wie "15)" und ohne Länderkürzel wie "DE | NL | DK". "p2", "p3", "p4" sind die Mengen für 2, 3 und 4 Personen als Zahl. "einheit" wie gedruckt (g, ml, EL …); bei Stückzahlen "".
"vorrat": true für Zutaten mit einem einzelnen Sternchen ("Gut, im Haus zu haben", z. B. Wasser, Öl, Salz, Pfeffer), je Zutat ein eigener Eintrag. Steht dort keine Zahl, bleiben die Mengen null.
"schritte": je nummeriertem Schritt der vollständige Text ohne Überschrift und ohne Sternchen. Angaben in der Form "300 ml [450 ml | 600 ml]" genau so übernehmen, denn sie gelten für 2 [3 | 4] Personen. Tipps in Kästen, die zum Kochen gehören, an den passenden Schritt anhängen. Werbung, QR-Codes, Gerätelisten und Hinweise zur Kochbox weglassen.
"schlagworte": ein bis drei passende aus der vorgegebenen Liste; "vegetarisch" oder "vegan" nur, wenn es auf der Karte steht.
"foto": Rechteck um das große Gerichtfoto auf der Vorderseite in Pixeln (x1, y1 links oben, x2, y2 rechts unten), ohne weißen Rand, Text und Zutatenbilder; ohne Vorderseite alles 0.
"unsicher": kurze Hinweise auf Deutsch für einen Menschen, der nachprüft, z. B. "Menge Pinienkerne für 4 schwer lesbar". Leer, wenn alles klar lesbar war.`;

export function inhalt(bilder: string[]) {
  return [...bilder.flatMap((data, i) => [
    { type: 'text', text: `Foto ${i + 1}:` },
    { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data } }]),
  { type: 'text', text: 'Übertrage diese Karte in das vorgegebene Format.' }];
}

const s = { type: 'string' };
const ganz = { type: 'integer' };
const zahlOderNull = { anyOf: [{ type: 'number' }, { type: 'null' }] };
const objekt = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
export const SCHEMA = objekt({
  vorderseite: ganz, zusammen: { type: 'boolean' }, titel: s, untertitel: s,
  minuten_von: zahlOderNull, minuten_bis: zahlOderNull, kcal: zahlOderNull,
  zutaten: { type: 'array', items: objekt({ name: s, einheit: s, vorrat: { type: 'boolean' }, p2: zahlOderNull, p3: zahlOderNull, p4: zahlOderNull }) },
  schritte: { type: 'array', items: s },
  schlagworte: { type: 'array', items: { type: 'string', enum: SCHLAGWORTE } },
  foto: objekt({ x1: ganz, y1: ganz, x2: ganz, y2: ganz }),
  unsicher: { type: 'array', items: s },
});

const zahl = (v: unknown, max: number) => (typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= max ? v : null);

/** Antwort prüfen und in die Form der App bringen; Auffälligkeiten werden zu Hinweisen. */
export function uebersetze(j: any) {
  const zutaten: Zutat[] = (Array.isArray(j?.zutaten) ? j.zutaten : []).slice(0, 60).flatMap((z: any) => {
    const name = text(z?.name, 120);
    if (!name) return [];
    const einheit = text(z.einheit, 20).replace(/^(stück|stk\.?)$/i, '');
    const mengen = Object.fromEntries(PERSONEN.map((p) => [p, zahl(z[`p${p}`], 10000)]).filter(([, m]) => m != null)) as Record<string, number>;
    return [{ name, einheit, vorrat: z.vorrat === true, mengen }];
  });
  const schritte = (Array.isArray(j?.schritte) ? j.schritte : []).slice(0, 20).map((t: unknown) => ({ text: text(t, 3000) })).filter((x: any) => x.text);
  const von = zahl(j?.minuten_von, 2880); const bis = zahl(j?.minuten_bis, 2880) ?? von;
  const titel = text(j?.titel, 200);
  const f = j?.foto ?? {};
  const foto = [f.x1, f.y1, f.x2, f.y2].every(Number.isFinite) && f.x2 - f.x1 > 200 && f.y2 - f.y1 > 200 ? [f.x1, f.y1, f.x2, f.y2] : null;

  const hinweise: string[] = [];
  if (j?.zusammen === false) hinweise.push('Vorder- und Rückseite gehören vielleicht nicht zusammen.');
  if (!titel) hinweise.push('Der Name war nicht lesbar.');
  if (!zutaten.some((z) => !z.vorrat)) hinweise.push('Es wurden keine Zutaten erkannt.');
  if (!schritte.length) hinweise.push('Es wurden keine Kochschritte erkannt.');
  for (const z of zutaten.filter((x) => !x.vorrat)) {
    const m = PERSONEN.map((p) => z.mengen[p]);
    if (m.some((x) => x == null)) hinweise.push(`${z.name}: Menge fehlt für ${PERSONEN.filter((_, i) => m[i] == null).join(', ')} Personen.`);
    else if (m[0] > m[1] || m[1] > m[2]) hinweise.push(`${z.name}: Mengen passen nicht zusammen (${m.join(', ')}).`);
  }
  for (const u of Array.isArray(j?.unsicher) ? j.unsicher : []) { const t = text(u, 200); if (t) hinweise.push(t); }
  return {
    felder: { titel, untertitel: text(j?.untertitel, 200), portionen: 2, dauer_min: von && bis ? Math.round((von + bis) / 2) : null,
      schlagworte: [...new Set((Array.isArray(j?.schlagworte) ? j.schlagworte : []).filter((x: string) => SCHLAGWORTE.includes(x)))].slice(0, 3) as string[], zutaten, schritte },
    vorderseite: [1, 2].includes(j?.vorderseite) ? j.vorderseite : 0,
    foto, kcal: zahl(j?.kcal, 5000), hinweise: hinweise.slice(0, 12),
  };
}
