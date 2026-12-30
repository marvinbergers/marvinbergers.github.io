// Suchen und Filtern in der geladenen Sammlung.
export const norm = (t) => `${t ?? ''}`.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/** filter: { text, favorit, schnell, schlagwort }; favoriten: Set der Rezept-IDs. Neueste zuerst. */
export function filtere(rezepte, filter, favoriten = new Set()) {
  const worte = norm(filter.text).split(/\s+/).filter(Boolean);
  return rezepte.filter((r) => {
    if (filter.favorit && !favoriten.has(r.id)) return false;
    if (filter.schnell && !(r.dauer_min && r.dauer_min <= 30)) return false;
    if (filter.schlagwort && !r.schlagworte.includes(filter.schlagwort)) return false;
    const text = norm([r.titel, r.untertitel, ...r.schlagworte, ...r.zutaten.map((z) => z.name)].join(' '));
    return worte.every((w) => text.includes(w));
  }).sort((a, b) => `${b.erstellt_am}`.localeCompare(`${a.erstellt_am}`));
}

/** Alle Schlagworte, häufigste zuerst. */
export function schlagworte(rezepte) {
  const n = new Map();
  for (const r of rezepte) for (const s of r.schlagworte) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([s]) => s);
}

/** „schnell, Pasta , pasta“ → ['schnell', 'Pasta'] */
export function schlagworteAusText(t) {
  const da = new Set();
  return t.split(',').map((s) => s.trim()).filter((s) => s && !da.has(norm(s)) && da.add(norm(s)));
}

export const dauerText = (min) => (!min ? '' : min < 60 ? `${min} Min.` : `${Math.floor(min / 60)} Std.${min % 60 ? ` ${min % 60} Min.` : ''}`);
