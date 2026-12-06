// Reine Logik der Spartipps (in Node testbar): Zusammenfassung säubern, Prompt bauen, Antwort prüfen.
// Datenschutz: Es gehen nur Gewerk-Namen, Bereiche und Beträge an die Claude API – keine Firmen, Personen, Adressen.
// Gewerk-IDs werden durch G1, G2 … ersetzt und nach der Antwort zurückübersetzt.

export const MODELL = 'claude-opus-5-5';
export const MAX_GEWERKE = 80;
const BEREICHE = ['Rohbau', 'Ausbau', 'Technik', 'Ausstattung', 'Nebenkosten', 'Erwerb'];

const zahl = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n) : 0; };
const text = (v: unknown, max = 60) => `${v ?? ''}`.replace(/[\r\n\t]+/g, ' ').slice(0, max);

export type Gewerk = { id: string; name: string; bereich: string; eigenleistung: boolean; budget: number;
  prognose: number; ist: number; vergeben: number; angebote: number; anzahlAngebote: number };
export type Zusammenfassung = { gesamt: Record<string, number>; gewerke: (Omit<Gewerk, 'id'> & { kurz: string })[]; ids: Record<string, string> };

/** Nimmt nur erlaubte Felder aus der Anfrage der App. */
export function bereinige(body: any): { ok: true; z: Zusammenfassung } | { ok: false; fehler: string } {
  const g = body?.gewerke;
  if (!Array.isArray(g) || !g.length) return { ok: false, fehler: 'keine Gewerke' };
  if (g.length > MAX_GEWERKE) return { ok: false, fehler: 'zu viele Gewerke' };
  const ids: Record<string, string> = {};
  const gewerke = g.map((x: any, i: number) => {
    const kurz = `G${i + 1}`;
    ids[kurz] = `${x.id}`;
    return { kurz, name: text(x.name), bereich: BEREICHE.includes(x.bereich) ? x.bereich : 'Ausbau', eigenleistung: !!x.eigenleistung,
      budget: zahl(x.budget),
      prognose: zahl(x.prognose), ist: zahl(x.ist), vergeben: zahl(x.vergeben), angebote: zahl(x.angebote), anzahlAngebote: zahl(x.anzahlAngebote) };
  });
  const gs = body?.gesamt ?? {};
  const gesamt = { budget: zahl(gs.budget), prognose: zahl(gs.prognose), frei: zahl(gs.frei), bezahlt: zahl(gs.bezahlt) };
  return { ok: true, z: { gesamt, gewerke, ids } };
}

export const SYSTEM = `Du berätst eine Familie, die ein Wohnhaus umbaut und zwei Anbauten errichtet. Es gibt ein gemeinsames Budget je Gewerk.
Viel Innenausbau machen sie selbst. Alle Beträge sind brutto in Euro.
Finde 4 bis 7 konkrete, realistische Sparmöglichkeiten, mit denen Geld für überplante Posten frei wird.
Berücksichtige: Gewerke über Budget, Angebote ohne Vergleichsangebot, Eigenleistung (realistisch für Heimwerker: Maler, Bodenbeläge, Abbruch, Trockenbau teilweise – nicht Statik, Elektro-Abnahme, Gas), günstigere Ausführungen, zeitliches Verschieben (z. B. Ausstattung später), Förderprogramme in Deutschland (z. B. BEG für Wärmepumpen, nur wenn passend).
Schätze die Ersparnis vorsichtig. Beziehe jeden Tipp auf genau ein Gewerk (Kürzel G…), dessen Budget sinkt.
Schreibe Deutsch, kurz und ohne Fachjargon. Erfinde keine Zahlen, die nicht aus den Daten oder üblichen Marktpreisen folgen.`;

export function nachricht(z: Zusammenfassung): string {
  const { ids: _ids, ...daten } = z;
  return `Kostenstand (JSON):\n${JSON.stringify(daten)}\n\nGib die Spartipps im vorgegebenen Format zurück.`;
}

export const SCHEMA = {
  type: 'object',
  properties: {
    tipps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          titel: { type: 'string' },
          begruendung: { type: 'string' },
          gewerk: { type: 'string' },
          ersparnis: { type: 'integer' },
        },
        required: ['titel', 'begruendung', 'gewerk', 'ersparnis'],
        additionalProperties: false,
      },
    },
  },
  required: ['tipps'],
  additionalProperties: false,
};

/** Antwort prüfen und Kürzel zurück in Gewerk-IDs übersetzen. */
export function uebersetze(json: any, ids: Record<string, string>) {
  const tipps = Array.isArray(json?.tipps) ? json.tipps : [];
  return tipps.slice(0, 10).map((t: any) => ({
    titel: text(t.titel, 120), begruendung: text(t.begruendung, 600),
    gewerk_id: ids[`${t.gewerk}`] ?? null,
    ersparnis: Math.max(0, zahl(t.ersparnis)),
  })).filter((t: any) => t.titel);
}
