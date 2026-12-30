// Rechnen mit Tagen als „2026-12-30“, unabhängig von Uhrzeit und Zeitumstellung.
const zwei = (n) => `${n}`.padStart(2, '0');
export const heute = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`;
const utc = (tag) => new Date(`${tag}T00:00:00Z`);
export const plus = (tag, n) => new Date(utc(tag).getTime() + n * 864e5).toISOString().slice(0, 10);
export const montag = (tag) => plus(tag, -((utc(tag).getUTCDay() + 6) % 7));
export const woche = (mo) => Array.from({ length: 7 }, (_, i) => plus(mo, i));
export const istTag = (t) => /^\d{4}-\d{2}-\d{2}$/.test(t ?? '') && !Number.isNaN(utc(t).getTime());

const text = (tag, form) => utc(tag).toLocaleDateString('de-DE', { ...form, timeZone: 'UTC' });
export const tagName = (tag, jetzt = heute()) => (tag === jetzt ? 'Heute' : tag === plus(jetzt, 1) ? 'Morgen' : text(tag, { weekday: 'long' }));
export const datumKurz = (tag) => text(tag, { day: 'numeric', month: 'long' });
export const wochenName = (mo, jetzt = heute()) => ({ [montag(jetzt)]: 'Diese Woche', [plus(montag(jetzt), 7)]: 'Nächste Woche', [plus(montag(jetzt), -7)]: 'Letzte Woche' })[mo]
  ?? `${text(mo, { day: 'numeric', month: 'numeric' })} bis ${text(plus(mo, 6), { day: 'numeric', month: 'numeric' })}`;
