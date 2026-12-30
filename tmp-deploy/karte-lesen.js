// supabase/functions/karte-lesen/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";
import Anthropic from "npm:@anthropic-ai/sdk@1.15.0";

// supabase/functions/karte-lesen/logic.ts
var MODELL = "claude-opus-5-6";
var MAX_DATEN = 6e6;
var SCHLAGWORTE = ["vegetarisch", "vegan", "Fleisch", "Geflügel", "Fisch", "Pasta", "Reis", "Kartoffeln", "Suppe", "Salat", "Curry", "Burger", "Ofen", "Wraps", "Asiatisch"];
var PERSONEN = ["2", "3", "4"];
var text = (v, max) => `${v ?? ""}`.replace(/\s+/g, " ").trim().slice(0, max);
function bereinige(body) {
  const b = body?.bilder;
  if (!Array.isArray(b) || b.length < 1 || b.length > 2) return { ok: false, fehler: "ein oder zwei Fotos nötig" };
  for (const x of b) {
    if (typeof x !== "string" || !x || !/^[A-Za-z0-9+/]+={0,2}$/.test(x)) return { ok: false, fehler: "Foto unlesbar" };
    if (x.length > MAX_DATEN) return { ok: false, fehler: "Foto zu groß" };
  }
  return { ok: true, bilder: b };
}
var SYSTEM = `Du überträgst gedruckte HelloFresh-Rezeptkarten in ein Kochbuch. Du bekommst Vorder- und Rückseite einer Karte als Fotos, die Reihenfolge kann vertauscht sein; manchmal fehlt eine Seite.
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
function inhalt(bilder) {
  return [
    ...bilder.flatMap((data, i) => [
      { type: "text", text: `Foto ${i + 1}:` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data } }
    ]),
    { type: "text", text: "Übertrage diese Karte in das vorgegebene Format." }
  ];
}
var s = { type: "string" };
var ganz = { type: "integer" };
var zahlOderNull = { anyOf: [{ type: "number" }, { type: "null" }] };
var objekt = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
var SCHEMA = objekt({
  vorderseite: ganz,
  zusammen: { type: "boolean" },
  titel: s,
  untertitel: s,
  minuten_von: zahlOderNull,
  minuten_bis: zahlOderNull,
  kcal: zahlOderNull,
  zutaten: { type: "array", items: objekt({ name: s, einheit: s, vorrat: { type: "boolean" }, p2: zahlOderNull, p3: zahlOderNull, p4: zahlOderNull }) },
  schritte: { type: "array", items: s },
  schlagworte: { type: "array", items: { type: "string", enum: SCHLAGWORTE } },
  foto: objekt({ x1: ganz, y1: ganz, x2: ganz, y2: ganz }),
  unsicher: { type: "array", items: s }
});
var zahl = (v, max) => typeof v === "number" && Number.isFinite(v) && v > 0 && v <= max ? v : null;
function uebersetze(j) {
  const zutaten = (Array.isArray(j?.zutaten) ? j.zutaten : []).slice(0, 60).flatMap((z) => {
    const name = text(z?.name, 120);
    if (!name) return [];
    const einheit = text(z.einheit, 20).replace(/^(stück|stk\.?)$/i, "");
    const mengen = Object.fromEntries(PERSONEN.map((p) => [p, zahl(z[`p${p}`], 1e4)]).filter(([, m]) => m != null));
    return [{ name, einheit, vorrat: z.vorrat === true, mengen }];
  });
  const schritte = (Array.isArray(j?.schritte) ? j.schritte : []).slice(0, 20).map((t) => ({ text: text(t, 3e3) })).filter((x) => x.text);
  const von = zahl(j?.minuten_von, 2880);
  const bis = zahl(j?.minuten_bis, 2880) ?? von;
  const titel = text(j?.titel, 200);
  const f = j?.foto ?? {};
  const foto = [f.x1, f.y1, f.x2, f.y2].every(Number.isFinite) && f.x2 - f.x1 > 200 && f.y2 - f.y1 > 200 ? [f.x1, f.y1, f.x2, f.y2] : null;
  const hinweise = [];
  if (j?.zusammen === false) hinweise.push("Vorder- und Rückseite gehören vielleicht nicht zusammen.");
  if (!titel) hinweise.push("Der Name war nicht lesbar.");
  if (!zutaten.some((z) => !z.vorrat)) hinweise.push("Es wurden keine Zutaten erkannt.");
  if (!schritte.length) hinweise.push("Es wurden keine Kochschritte erkannt.");
  for (const z of zutaten.filter((x) => !x.vorrat)) {
    const m = PERSONEN.map((p) => z.mengen[p]);
    if (m.some((x) => x == null)) hinweise.push(`${z.name}: Menge fehlt für ${PERSONEN.filter((_, i) => m[i] == null).join(", ")} Personen.`);
    else if (m[0] > m[1] || m[1] > m[2]) hinweise.push(`${z.name}: Mengen passen nicht zusammen (${m.join(", ")}).`);
  }
  for (const u of Array.isArray(j?.unsicher) ? j.unsicher : []) {
    const t = text(u, 200);
    if (t) hinweise.push(t);
  }
  return {
    felder: {
      titel,
      untertitel: text(j?.untertitel, 200),
      portionen: 2,
      dauer_min: von && bis ? Math.round((von + bis) / 2) : null,
      schlagworte: [...new Set((Array.isArray(j?.schlagworte) ? j.schlagworte : []).filter((x) => SCHLAGWORTE.includes(x)))].slice(0, 3),
      zutaten,
      schritte
    },
    vorderseite: [1, 2].includes(j?.vorderseite) ? j.vorderseite : 0,
    foto,
    kcal: zahl(j?.kcal, 5e3),
    hinweise: hinweise.slice(0, 12)
  };
}

// supabase/functions/karte-lesen/website.ts
var VERZEICHNIS = "https://www.hellofresh.de/sitemap_recipe_pages.xml";
var KANDIDATEN = 5;
var HALTBAR = 6 * 36e5;
var schluessel = (t) => t.toLowerCase().replace(/ß|sz/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
var dreier = (t) => {
  const s2 = /* @__PURE__ */ new Set();
  const x = ` ${t} `;
  for (let i = 0; i < x.length - 2; i++) s2.add(x.slice(i, i + 3));
  return s2;
};
function aehnlich(a, b) {
  let n = 0;
  for (const x of a) if (b.has(x)) n++;
  return 2 * n / (a.size + b.size || 1);
}
function kandidaten(titel, adressen2) {
  const t = dreier(schluessel(titel));
  return adressen2.map((url) => {
    const slug = url.split("/").pop().replace(/-[0-9a-f]{24}$/, "");
    return { url, punkte: aehnlich(t, dreier(schluessel(slug.replace(/-?thermomix/, "")))) - (slug.includes("thermomix") ? 0.15 : 0) };
  }).filter((k) => k.punkte > 0.45).sort((a, b) => b.punkte - a.punkte).slice(0, KANDIDATEN).map((k) => k.url);
}
function leseSeite(html) {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    const r = JSON.parse(m[1]).props.pageProps.ssrPayload.recipe;
    const namen = new Map(r.ingredients.map((i) => [i.id, i.name]));
    const zutaten = /* @__PURE__ */ new Map();
    for (const y of r.yields) for (const i of y.ingredients) {
      const name = `${namen.get(i.id) ?? ""}`;
      if (!zutaten.has(i.id)) zutaten.set(i.id, { name, mengen: {} });
      if (i.amount > 0) zutaten.get(i.id).mengen[y.yields] = i.amount;
    }
    if (!/^\/[\w./-]+\.(jpe?g|png)$/i.test(r.imagePath ?? "") || !/^https:\/\/www\.hellofresh\.de\/recipes\//.test(r.websiteUrl ?? "")) return null;
    const kcal = (r.nutrition ?? []).find((n) => /kcal/i.test(n.unit ?? ""))?.amount ?? null;
    return { url: r.websiteUrl, kcal, bild: `https://img.hellofresh.com/f_jpg,fl_lossy,q_auto,w_1600/hellofresh_s3${r.imagePath}`, zutaten: [...zutaten.values()] };
  } catch {
    return null;
  }
}
function vergleiche(zutaten, kcal, seite) {
  const karte = zutaten.filter((z) => !z.vorrat);
  const web = seite.zutaten.map((z) => ({ ...z, d: dreier(schluessel(z.name)) }));
  let gefunden = 0;
  let gleich = 0;
  const abweichungen = [];
  for (const z of karte) {
    const d = dreier(schluessel(z.name));
    const [w] = web.map((x) => ({ x, p: aehnlich(d, x.d) })).sort((a, b) => b.p - a.p);
    if (!w || w.p < 0.6) continue;
    gefunden++;
    if (z.mengen["2"] === w.x.mengen["2"]) gleich++;
    for (const p of ["2", "3", "4"]) {
      const [k, s2] = [z.mengen[p], w.x.mengen[p]];
      if (k != null && s2 != null && k !== s2) abweichungen.push(`${z.name} für ${p}: Karte ${de(k)}, HelloFresh-Website ${de(s2)}${z.einheit ? ` ${z.einheit}` : ""}.`);
    }
  }
  const n = karte.length || 1;
  const nah = kcal != null && seite.kcal != null && Math.abs(kcal - seite.kcal) <= 5;
  const punkte = gefunden / n + gleich / n + (nah ? 0.5 : 0);
  return { punkte, abweichungen, passt: karte.length > 2 && gefunden / n >= 0.85 && gleich / n >= (nah ? 0.6 : 0.8) };
}
var de = (n) => `${n}`.replace(".", ",");
var verzeichnis = null;
async function hole(url, abbruch) {
  const r = await fetch(url, { signal: abbruch, headers: { Accept: "text/html,application/xml", "Accept-Language": "de" } });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.text();
}
async function adressen(abbruch) {
  if (verzeichnis && Date.now() - verzeichnis.stand < HALTBAR) return verzeichnis.adressen;
  const alle = [...(await hole(VERZEICHNIS, abbruch)).matchAll(/<loc>(https:\/\/www\.hellofresh\.de\/recipes\/[a-z0-9-]+)<\/loc>/g)].map((m) => m[1]);
  verzeichnis = { stand: Date.now(), adressen: alle };
  return alle;
}
async function findeSeite(titel, zutaten, kcal) {
  if (!titel) return null;
  const abbruch = AbortSignal.timeout(2e4);
  try {
    const urls = kandidaten(titel, await adressen(abbruch));
    const geholt = await Promise.allSettled(urls.map(async (u) => leseSeite(await hole(u, abbruch))));
    const seiten = geholt.flatMap((s2) => s2.status === "fulfilled" && s2.value ? [{ s: s2.value, v: vergleiche(zutaten, kcal, s2.value) }] : []).sort((a, b) => b.v.punkte - a.v.punkte);
    const treffer = seiten.find((t) => t.v.passt && !t.s.url.includes("thermomix"));
    return { link: treffer?.s.url ?? null, abweichungen: treffer?.v.abweichungen ?? [], bilder: [...new Set(seiten.map((t) => t.s.bild))] };
  } catch {
    return null;
  }
}

// supabase/functions/karte-lesen/index.ts
var cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://marvinbergers.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};
var json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
var claude = new Anthropic({ apiKey: Deno.env.get("ANTHROPIC_API_KEY") });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { fehler: "nur POST" });
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
  if (!token) return json(401, { fehler: "nicht angemeldet" });
  const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("APP_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: u, error: ue } = await sb.auth.getUser(token);
  if (ue || !u?.user) return json(401, { fehler: "nicht angemeldet" });
  const { data: darf } = await sb.rpc("darf_rezepte");
  if (darf !== true) return json(403, { fehler: "nicht freigeschaltet" });
  const b = bereinige(await req.json().catch(() => null));
  if (!b.ok) return json(400, { fehler: b.fehler });
  let antwort;
  try {
    antwort = await claude.beta.messages.create({
      model: MODELL,
      max_tokens: 16e3,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: "user", content: inhalt(b.bilder) }]
    });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { fehler: "Claude ist gerade ausgelastet – bitte später nochmal." });
    if (e instanceof Anthropic.AuthenticationError) return json(500, { fehler: "Claude-Schlüssel fehlt oder ist ungültig (Secret ANTHROPIC_API_KEY)." });
    if (e instanceof Anthropic.APIError) return json(502, { fehler: `Claude-Fehler ${e.status}` });
    return json(502, { fehler: "Claude nicht erreichbar" });
  }
  if (antwort.stop_reason === "refusal") return json(422, { fehler: "Claude hat die Anfrage abgelehnt." });
  if (antwort.stop_reason !== "end_turn") return json(502, { fehler: "Antwort unvollständig." });
  const textBlock = antwort.content.filter((x) => x.type === "text").at(-1);
  let karte;
  try {
    karte = uebersetze(JSON.parse(textBlock?.text ?? ""));
  } catch {
    return json(502, { fehler: "Antwort unvollständig." });
  }
  const website = await findeSeite(karte.felder.titel, karte.felder.zutaten, karte.kcal);
  return json(200, { ...karte, website, modell: antwort.model });
});
