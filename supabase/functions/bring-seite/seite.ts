// Seite, aus der Bring die Zutaten liest (schema.org-Recipe). Supabase liefert sie als text/plain aus; Bring stört das nicht.
export type Freigabe = { titel: string; portionen: number; zutaten: string[] };
const ZEICHEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const sicher = (t: string) => t.replace(/[&<>"]/g, (z) => ZEICHEN[z]);

export const istSchluessel = (s: string | null): s is string => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(s ?? '');

export function seite({ titel, portionen, zutaten }: Freigabe): string {
  const daten = { '@context': 'https://schema.org', '@type': 'Recipe', name: titel, author: { '@type': 'Person', name: 'Rezepte' },
    recipeYield: `${portionen} ${portionen === 1 ? 'Portion' : 'Portionen'}`, recipeIngredient: zutaten };
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${sicher(titel)}</title>
<script type="application/ld+json">${JSON.stringify(daten).replace(/</g, '\\u003c')}</script></head>
<body><h1>${sicher(titel)}</h1><ul>${zutaten.map((z) => `<li>${sicher(z)}</li>`).join('')}</ul></body></html>
`;
}
