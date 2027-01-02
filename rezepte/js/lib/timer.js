// Küchentimer: laufen beim Blättern weiter und überstehen einen Neustart der App. Der Ton braucht die offene App.
const SCHLUESSEL = 'rezepte-timer';
const KLINGELN = 60_000;
let liste = [];
let takt = null; let ton = null; let letzterTon = 0;
const hoerer = new Set();
try { liste = (JSON.parse(globalThis.localStorage?.getItem(SCHLUESSEL) ?? '[]')).filter((t) => t.ende > Date.now() - 3_600_000); } catch { /* unlesbar: keine Timer */ }

const melde = () => hoerer.forEach((f) => f());
const merke = () => { try { localStorage.setItem(SCHLUESSEL, JSON.stringify(liste)); } catch { /* dann ohne */ } };
function klingle() {
  if (!ton) return;
  for (const i of [0, 0.25, 0.5]) {
    const o = ton.createOscillator(); const g = ton.createGain(); const ab = ton.currentTime + i;
    o.frequency.value = 880; g.gain.setValueAtTime(0.4, ab); g.gain.exponentialRampToValueAtTime(0.001, ab + 0.2);
    o.connect(g).connect(ton.destination); o.start(ab); o.stop(ab + 0.2);
  }
}
function tick() {
  const jetzt = Date.now();
  if (liste.some((t) => t.ende <= jetzt && jetzt - t.ende < KLINGELN) && jetzt - letzterTon >= 2500) { letzterTon = jetzt; klingle(); globalThis.navigator?.vibrate?.(400); }
  melde();
}
function laufe() {
  if (liste.length) takt ??= setInterval(tick, 500); else { clearInterval(takt); takt = null; }
}
laufe();

export const timer = {
  get liste() { return liste; },
  abonniere(f) { hoerer.add(f); return () => hoerer.delete(f); },
  /** Muss aus einem Tippen heraus kommen, sonst bleibt der Ton auf dem iPhone stumm. */
  starte(name, minuten, weg, titel) {
    try { const Ton = globalThis.AudioContext ?? globalThis.webkitAudioContext; ton ??= Ton ? new Ton() : null; ton?.resume?.(); } catch { ton = null; }
    liste = [...liste, { id: crypto.randomUUID(), name, titel, ende: Date.now() + minuten * 60_000, weg }].sort((a, b) => a.ende - b.ende);
    merke(); laufe(); melde();
  },
  weg(id) { liste = liste.filter((t) => t.id !== id); merke(); laufe(); melde(); },
  vergiss() { liste = []; merke(); laufe(); melde(); },
};
