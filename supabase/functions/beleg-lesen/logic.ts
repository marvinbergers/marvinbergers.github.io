// Reine Logik der Beleg-Erkennung (in Node testbar): Anfrage prüfen, Nachricht bauen, Antwort prüfen.
// An die Claude API gehen nur das Dokument und die Gewerk-Namen/Bereiche; Gewerk-IDs werden durch G1, G2 … ersetzt.

export const MODELL = 'claude-sonnet-5-5';
export const MAX_GEWERKE = 80;
export const MAX_DATEN = 11_500_000; // Base64-Zeichen ≈ 8 MB Datei
export const TYPEN = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const ARTEN = ['Rechnung', 'Abschlag', 'Schlussrechnung', 'Bon', 'Gutschrift'];
const NUR_BELEG = ['art', 'faellig_am', 'skonto_bis', 'betrag_skonto', 'bezahlt_am'];

const text = (v: unknown, max: number) => `${v ?? ''}`.replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim().slice(0, max);

export type Anfrage = { art: 'beleg' | 'angebot'; typ: string; daten: string;
  gewerke: { kurz: string; name: string; bereich: string }[]; ids: Record<string, string> };

/** Nimmt nur erlaubte Felder aus der Anfrage der App. */
export function bereinige(body: any): { ok: true; z: Anfrage } | { ok: false; fehler: string } {
  if (body?.art !== 'beleg' && body?.art !== 'angebot') return { ok: false, fehler: 'unbekannte Art' };
  if (!TYPEN.includes(body.typ)) return { ok: false, fehler: 'Dateityp wird nicht unterstützt' };
  const daten = body.daten;
  if (typeof daten !== 'string' || !daten) return { ok: false, fehler: 'keine Datei' };
  if (daten.length > MAX_DATEN) return { ok: false, fehler: 'Datei zu groß' };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(daten)) return { ok: false, fehler: 'Datei unlesbar' };
  const g = Array.isArray(body.gewerke) ? body.gewerke : [];
  if (g.length > MAX_GEWERKE) return { ok: false, fehler: 'zu viele Gewerke' };
  const ids: Record<string, string> = {};
  const gewerke = g.map((x: any, i: number) => {
    const kurz = `G${i + 1}`;
    ids[kurz] = `${x?.id}`;
    return { kurz, name: text(x?.name, 60), bereich: text(x?.bereich, 30) };
  });
  return { ok: true, z: { art: body.art, typ: body.typ, daten, gewerke, ids } };
}

export const SYSTEM = `Du liest Rechnungen, Abschlagsrechnungen, Kassenbons und Angebote für den Umbau eines Wohnhauses in Deutschland aus.
Gib nur zurück, was im Dokument steht. Unbekanntes bleibt leer ("" bzw. null) – nichts raten, nichts erfinden.
Datumsangaben als JJJJ-MM-TT. Beträge in Euro als Zahl, brutto (inkl. MwSt.).
"firma" ist der Aussteller (Handwerker, Händler), nie der Empfänger.
"gegenstand" fasst in wenigen Worten zusammen, worum es geht (z. B. "2. Abschlag Dachstuhl", "Fliesenkleber und Fugenmasse").
"lohnanteil" nur, wenn Lohn-/Arbeitskosten ausdrücklich ausgewiesen sind (brutto, für § 35a EStG).
"faellig_am": Zahlungsziel als Datum; steht nur "zahlbar in 14 Tagen", rechne vom Rechnungsdatum.
"skonto_bis" und "betrag_skonto" nur, wenn Skonto angeboten wird.
"gewerk": Kürzel (G…) des am besten passenden Gewerks aus der Liste, sonst "".
"bezahlt": true nur, wenn das Dokument zeigt, dass schon bezahlt ist (Kassenbon, Kartenzahlung, Barzahlung, "Betrag dankend erhalten", Quittung); bei einer Rechnung mit Zahlungsziel false.`;

export function inhalt(z: Anfrage) {
  const datei = z.typ === 'application/pdf'
    ? { type: 'document', source: { type: 'base64', media_type: z.typ, data: z.daten } }
    : { type: 'image', source: { type: 'base64', media_type: z.typ, data: z.daten } };
  const liste = z.gewerke.length ? z.gewerke.map((g) => `${g.kurz}: ${g.name} (${g.bereich})`).join('\n') : '(keine)';
  const was = z.art === 'beleg'
    ? `Das ist ein Beleg. "art" ist eine von: ${ARTEN.join(', ')}.`
    : 'Das ist ein Angebot. "art", "faellig_am", "skonto_bis" und "betrag_skonto" bleiben leer.';
  return [datei, { type: 'text', text: `${was}\n\nGewerke:\n${liste}\n\nLies das Dokument aus und gib die Felder im vorgegebenen Format zurück.` }];
}

const s = { type: 'string' };
const zahlOderNull = { anyOf: [{ type: 'number' }, { type: 'null' }] };
export const SCHEMA = {
  type: 'object',
  properties: { datum: s, firma: s, art: s, gegenstand: s, gewerk: s, betrag: zahlOderNull, lohnanteil: zahlOderNull,
    faellig_am: s, skonto_bis: s, betrag_skonto: zahlOderNull, bezahlt: { type: 'boolean' } },
  required: ['datum', 'firma', 'art', 'gegenstand', 'gewerk', 'betrag', 'lohnanteil', 'faellig_am', 'skonto_bis', 'betrag_skonto', 'bezahlt'],
  additionalProperties: false,
};

function datum(v: unknown): string | undefined {
  const t = `${v ?? ''}`.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return undefined;
  const d = new Date(`${t}T12:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t ? t : undefined;
}
function betrag(v: unknown): number | undefined {
  if (v == null || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 && n < 10_000_000 ? Math.round(n * 100) / 100 : undefined;
}

/** Antwort prüfen; nur gültige Werte kommen zurück. */
export function uebersetze(json: any, ids: Record<string, string>, art: 'beleg' | 'angebot') {
  const j = json ?? {};
  const roh: Record<string, unknown> = {
    datum: datum(j.datum),
    firma: text(j.firma, 120) || undefined,
    art: ARTEN.includes(j.art) ? j.art : undefined,
    gegenstand: text(j.gegenstand, 200) || undefined,
    gewerk_id: ids[`${j.gewerk}`],
    betrag: betrag(j.betrag),
    lohnanteil: betrag(j.lohnanteil),
    faellig_am: datum(j.faellig_am),
    skonto_bis: datum(j.skonto_bis),
    betrag_skonto: betrag(j.betrag_skonto),
    // Schon bezahlt (Bon, Kartenzahlung …): bezahlt am Belegdatum.
    bezahlt_am: j.bezahlt === true ? datum(j.datum) : undefined,
  };
  return Object.fromEntries(Object.entries(roh).filter(([k, v]) => v !== undefined && (art === 'beleg' || !NUR_BELEG.includes(k))));
}
