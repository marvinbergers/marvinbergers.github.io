// supabase/functions/timer-push/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.119.0";

// supabase/functions/timer-push/logic.ts
var text = new TextEncoder();
var b64u = (b) => btoa(String.fromCharCode(...b instanceof Uint8Array ? b : new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
var ausB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (z) => z.charCodeAt(0));
var kette = (...t) => {
  const g = new Uint8Array(t.reduce((n, x) => n + x.length, 0));
  let p = 0;
  for (const x of t) {
    g.set(x, p);
    p += x.length;
  }
  return g;
};
var P256 = { name: "ECDH", namedCurve: "P-256" };
async function hkdf(salz, von, info, laenge) {
  const k = await crypto.subtle.importKey("raw", von, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salz, info }, k, laenge * 8));
}
async function verschluessele(klartext, geraet, paar, salz = crypto.getRandomValues(new Uint8Array(16))) {
  const eigen = paar ?? await crypto.subtle.generateKey(P256, true, ["deriveBits"]);
  const von = new Uint8Array(await crypto.subtle.exportKey("raw", eigen.publicKey));
  const an = ausB64u(geraet.p256dh);
  const anKey = await crypto.subtle.importKey("raw", an, P256, false, []);
  const geheim = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: anKey }, eigen.privateKey, 256));
  const ikm = await hkdf(ausB64u(geraet.auth), geheim, kette(text.encode("WebPush: info\0"), an, von), 32);
  const schluessel = await crypto.subtle.importKey("raw", await hkdf(salz, ikm, text.encode("Content-Encoding: aes128gcm\0"), 16), "AES-GCM", false, ["encrypt"]);
  const iv = await hkdf(salz, ikm, text.encode("Content-Encoding: nonce\0"), 12);
  const inhalt = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, schluessel, kette(text.encode(klartext), new Uint8Array([2]))));
  return kette(salz, new Uint8Array([0, 0, 16, 0, von.length]), von, inhalt);
}
async function neuesPaar() {
  const p = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey("jwk", p.privateKey);
  return { kty, crv, x, y, d };
}
var oeffentlich = (jwk) => b64u(kette(new Uint8Array([4]), ausB64u(jwk.x), ausB64u(jwk.y)));
async function ausweis(endpoint, jwk, absender, jetzt = Date.now()) {
  const teil = (o) => b64u(text.encode(JSON.stringify(o)));
  const satz = `${teil({ typ: "JWT", alg: "ES256" })}.${teil({ aud: new URL(endpoint).origin, exp: Math.floor(jetzt / 1e3) + 12 * 3600, sub: absender })}`;
  const k = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, k, text.encode(satz));
  return `vapid t=${satz}.${b64u(s)}, k=${oeffentlich(jwk)}`;
}
async function sende(t, jwk, absender, netz = fetch) {
  const body = await verschluessele(JSON.stringify({ id: t.id, text: t.text, weg: t.weg }), t);
  let status = 0;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await netz(t.endpoint, {
        method: "POST",
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(7e3),
        headers: { Authorization: await ausweis(t.endpoint, jwk, absender), "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "600", Urgency: "high" }
      });
      status = r.status;
      await r.body?.cancel();
      if (status < 500 && status !== 429) return status;
    } catch {
      status = 0;
    }
  }
  return status;
}

// supabase/functions/timer-push/index.ts
var ORIGIN = Deno.env.get("APP_ORIGIN") ?? "https://marvinbergers.github.io";
var cors = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
var json = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
function serverSchluessel() {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const w = k.default ?? Object.values(k)[0];
    if (typeof w === "string" && w) return w;
  } catch {
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
}
var server = createClient(Deno.env.get("SUPABASE_URL"), serverSchluessel(), { auth: { persistSession: false } });
var ok = ({ data, error }) => {
  if (error) throw error;
  return data;
};
var sha = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))).join();
async function zugang() {
  const lies = async () => ok(await server.from("rezept_push_zugang").select("ruf, jwk").single());
  let z = await lies();
  if (!z.jwk) {
    ok(await server.from("rezept_push_zugang").update({ jwk: await neuesPaar() }).eq("id", 1).is("jwk", null));
    z = await lies();
  }
  return z;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { fehler: "nur POST" });
  try {
    const ruf = req.headers.get("x-timer");
    if (ruf) {
      const z = await zugang();
      if (await sha(ruf) !== await sha(z.ruf)) return json(401, { fehler: "nicht erlaubt" });
      const faellig = ok(await server.rpc("rezept_timer_faellig"));
      const status = await Promise.all(faellig.map((t) => sende(t, z.jwk, `${ORIGIN}/rezepte/`).catch(() => -1)));
      const schlecht = status.filter((s) => s < 200 || s > 299);
      if (schlecht.length) console.error("Push abgelehnt", schlecht.join());
      return json(200, { status });
    }
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer /, "");
    if (!token) return json(401, { fehler: "nicht angemeldet" });
    const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("APP_PUBLISHABLE_KEY") ?? Deno.env.get("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: u, error } = await sb.auth.getUser(token);
    if (error || !u?.user) return json(401, { fehler: "nicht angemeldet" });
    if ((await sb.rpc("darf_rezepte")).data !== true) return json(403, { fehler: "nicht freigeschaltet" });
    return json(200, { schluessel: oeffentlich((await zugang()).jwk) });
  } catch (e) {
    console.error("timer-push", e?.message);
    return json(500, { fehler: "gerade nicht m\xF6glich" });
  }
});
