import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { ausBase64, verkleinere } from '../lib/bild.js';
import { Hinweis } from '../data/remote.js';
import { ersetze } from '../lib/weg.js';
import { useStore } from './basis.js';
import { Kopf } from './Rahmen.js';

/** Erste Adresse im Text: Geteiltes kommt oft mit Begleittext. */
export const findeAdresse = (t) => {
  const m = t.match(/https?:\/\/[^\s<>"]+/i)?.[0] ?? t.trim().match(/^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?$/i)?.[0];
  return m ? m.replace(/[).,;!]+$/, '').replace(/^(?!https?:)/i, 'https://') : null;
};
const seite = (l) => { try { const u = new URL(l); return u.host.replace(/^www\./, '') + u.pathname.replace(/\/$/, ''); } catch { return null; } };

export function Link() {
  const store = useStore();
  const [link, setLink] = useState('');
  const [text, setText] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState('');
  const url = findeAdresse(link);
  const doppelt = url && [...store.aktive(), ...store.zuPruefen()].find((r) => r.quell_link && seite(r.quell_link) === seite(url));
  const lies = async (e, quelle) => {
    e.preventDefault();
    if (laeuft) return;
    if (quelle.url === null) { setFehler('Das ist keine Internetadresse. Beispiel: www.chefkoch.de/rezepte/…'); return; }
    setLaeuft(true); setFehler('');
    try {
      const { felder, bild, hinweise } = await store.linkLesen(quelle);
      const foto = bild ? await verkleinere(ausBase64(bild.daten, bild.typ)).catch(() => null) : null;
      const r = await store.speichern(null, { ...felder, hinweise, quelle: 'link', quell_link: url, status: 'pruefen' }, null, foto);
      ersetze(`#/rezept/${r.id}/bearbeiten`);
    } catch (x) {
      setLaeuft(false);
      setFehler(x instanceof Hinweis ? x.message : 'Hat nicht geklappt. Prüfe die Internetverbindung und versuche es noch einmal.');
    }
  };
  return html`<main class="seite tief formular link">
    <${Kopf} titel="Rezept aus dem Internet" zurueck="#/" />
    <h1>Rezept aus dem Internet</h1>
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
    <form class="feld-gruppe" onSubmit=${(e) => lies(e, { url })}>
      <label>Adresse der Seite<input value=${link} inputmode="url" autocapitalize="off" autocorrect="off" placeholder="Link einfügen" onInput=${(e) => setLink(e.target.value)} /></label>
      ${doppelt && html`<p class="hinweis">„${doppelt.titel}“ habt ihr schon von dieser Seite.</p>`}
      <button type="submit" class="knopf" disabled=${laeuft || !link.trim()}>${laeuft && !text.trim() ? 'Wird gelesen …' : 'Rezept holen'}</button></form>
    <form class="feld-gruppe" onSubmit=${(e) => lies(e, { text })}>
      <label>Oder Rezepttext einfügen <small>Aus Instagram, einer Nachricht oder einer gesperrten Seite</small>
        <textarea rows="6" value=${text} onInput=${(e) => setText(e.target.value)}></textarea></label>
      <button type="submit" class="knopf still" disabled=${laeuft || text.trim().length < 20}>${laeuft && text.trim() ? 'Wird gelesen …' : 'Text übernehmen'}</button></form>
    ${laeuft && html`<p class="hinweis" role="status">Das dauert bis zu einer Minute. Lass die App dabei offen.</p>`}
  </main>`;
}
