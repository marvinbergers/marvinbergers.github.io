import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';

export function Login({ auth }) {
  const [email, setEmail] = useState('');
  const [schritt, setSchritt] = useState('email');
  const [fehler, setFehler] = useState('');
  const [busy, setBusy] = useState(false);
  const anfordern = async (e) => {
    e.preventDefault();
    if (!email.trim() || busy) return;
    setFehler(''); setBusy(true);
    try { await auth.requestCode(email); setSchritt('code'); } catch (err) {
      const t = `${err?.message ?? ''}`.toLowerCase();
      setFehler(t.includes('signup') || err?.status === 422 || err?.status === 400 ? 'Diese Adresse ist nicht freigeschaltet.'
        : 'Der Code konnte nicht gesendet werden. Bitte in ein paar Minuten noch einmal versuchen.');
    } finally { setBusy(false); }
  };
  const code = async (e) => {
    const c = e.target.value.replace(/\D/g, '').slice(0, 6);
    e.target.value = c;
    if (c.length !== 6) return;
    setFehler(''); setBusy(true);
    try { await auth.verifyCode(email, c); } catch { setFehler('Der Code stimmt nicht oder ist abgelaufen.'); } finally { setBusy(false); }
  };
  return html`<main class="anmeldung tuch tuch-0"><div class="etikett"><h1>Rezepte</h1>
    ${schritt === 'email' ? html`<form onSubmit=${anfordern}><label>E-Mail-Adresse<input type="email" autocomplete="email" value=${email} onInput=${(e) => setEmail(e.target.value)} /></label>
        <button class="knopf" type="submit" disabled=${busy}>Code anfordern</button><p class="still-text">Du bekommst einen 6-stelligen Code. Danach bleibst du angemeldet.</p></form>`
      : html`<label>Code aus der E-Mail an ${email}<input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" onInput=${code} disabled=${busy} /></label>
        <button type="button" class="text-knopf" onClick=${() => { setSchritt('email'); setFehler(''); }}>Andere Adresse</button>`}
    ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}</div></main>`;
}
