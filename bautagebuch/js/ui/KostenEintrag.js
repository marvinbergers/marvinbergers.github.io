// Pop-up zum Anlegen und Bearbeiten von Beleg, Angebot, Gewerk und Zuschuss.
// Neuer Beleg (fotoZuerst): zuerst „📷 Foto aufnehmen“ oder „Ohne Foto“, dann das Formular.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { Blatt } from './Blatt.js';
import { Bestaetigung } from './Bestaetigung.js';
import { pickFile } from './capture.js';
import { Formular, angebotFelder, belegFelder, gewerkFelder, zuschussFelder, dateiHochladen, DokumentKnopf } from './KostenFormulare.js';
import { nachtragIds } from './KostenGewerk.js';

const ARTEN = {
  beleg: { tabelle: 'kosten_belege', neu: 'Neuer Beleg', felder: (c) => belegFelder(c.gewerke, c.angebote), datei: true,
    start: (c) => ({ art: 'Rechnung', datum: c.heute, geprueft: true, zur_verpflichtung: null }), titel: (x) => x.firma || 'Beleg' },
  angebot: { tabelle: 'kosten_angebote', neu: 'Neues Angebot', felder: (c) => angebotFelder(c.gewerke), datei: true,
    start: (c) => ({ status: 'Angebot', datum: c.heute, geprueft: true }), titel: (x) => x.firma || 'Angebot' },
  gewerk: { tabelle: 'kosten_gewerke', neu: 'Neues Gewerk', felder: (c, x) => gewerkFelder(c.gewerke, x?.id),
    start: () => ({ bereich: 'Ausbau', budget: 0, status: 'eingeplant' }), titel: (x) => x.name, vorSpeichern: (d) => ({ ...d, budget: d.budget ?? 0 }) },
  zuschuss: { tabelle: 'kosten_zuschuesse', neu: 'Neuer Zuschuss', felder: () => zuschussFelder(),
    start: (c) => ({ datum: c.heute }), titel: () => 'Zuschuss' },
};

export function KostenFormBlatt({ ctx, art, eintrag = null, vorgabe = {}, fotoZuerst = false, onClose }) {
  const a = ARTEN[art];
  const neu = !eintrag;
  const [schritt, setSchritt] = useState(neu && fotoZuerst ? 'frage' : 'formular');
  const [datei, setDatei] = useState(null);
  const [loeschFrage, setLoeschFrage] = useState(false);
  const [fehler, setFehler] = useState('');
  const darf = ctx.darf;
  // Ein Gewerk mit Belegen oder Angeboten lässt sich nicht löschen (sie verweisen darauf).
  const loeschbar = !neu && darf && (art !== 'gewerk' || !ctx.belege.some((b) => b.gewerk_id === eintrag.id) && !ctx.angebote.some((x) => x.gewerk_id === eintrag.id));

  async function foto() {
    const f = await pickFile({ kamera: true });
    if (!f) return;
    setDatei(f); setSchritt('formular');
  }
  const speichern = (zu) => async (d) => {
    const daten = a.vorSpeichern ? a.vorSpeichern(d) : d;
    const doc = datei ? await dateiHochladen(ctx.api, datei) : {};
    if (neu) await ctx.api.insert(a.tabelle, { ...daten, ...doc });
    else await ctx.api.update(a.tabelle, eintrag.id, { ...daten, ...doc });
    zu(); ctx.neu();
  };
  const pruefen = (zu) => async () => {
    try { await ctx.api.update(a.tabelle, eintrag.id, { geprueft: true }); zu(); ctx.neu(); }
    catch (err) { setFehler(`Hat nicht geklappt: ${err.message ?? err}`); }
  };

  const nachtrag = art === 'beleg' && eintrag?.angebot_id && nachtragIds(ctx.angebote).has(eintrag.angebot_id);
  const extra = html`
    ${nachtrag && html`<p><span class="k-chip nachtrag">Nachtrag</span></p>`}
    ${a.datei && !neu && html`<${DokumentKnopf} api=${ctx.api} eintrag=${eintrag} />`}
    ${a.datei && datei && html`<p class="hinweis">📎 ${datei.name}</p>`}
    ${a.datei && darf && html`<label class="k-feld breit"><span>${eintrag?.dokument_key || datei ? 'Dokument ersetzen' : 'Dokument (PDF oder Foto)'}</span>
      <input type="file" name="datei" accept="application/pdf,image/*" onChange=${(x) => setDatei(x.target.files?.[0] ?? null)} /></label>`}`;

  return html`<${Blatt} titel=${neu ? a.neu : a.titel(eintrag)} onClose=${onClose}
    ueber=${(zu) => loeschFrage && html`<${Bestaetigung} titel="In den Papierkorb?" text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setLoeschFrage(false)}
      onJa=${async () => {
        setLoeschFrage(false);
        try { await ctx.api.softDelete(a.tabelle, eintrag.id); zu(); ctx.neu(); }
        catch (err) { setFehler(`Löschen hat nicht geklappt: ${err.message ?? err}`); }
      }} />`}>
    ${(zu) => (schritt === 'frage'
      ? html`<div class="k-foto-frage">
          <button class="primaer" onClick=${foto}>📷 Foto aufnehmen</button>
          <button onClick=${() => setSchritt('formular')}>Ohne Foto</button>
        </div>`
      : html`<div class="k-form-blatt">
          <${Formular} felder=${a.felder(ctx, eintrag)} wert=${neu ? { ...a.start(ctx), ...vorgabe } : eintrag} nurLesen=${!darf}
            extra=${extra} onSave=${speichern(zu)} onCancel=${zu} ohneRueckfrage=${true}
            onDelete=${loeschbar ? () => setLoeschFrage(true) : null} />
          ${darf && !neu && (art === 'beleg' || art === 'angebot') && !eintrag.geprueft && html`<button data-pruefen onClick=${pruefen(zu)}>Als geprüft markieren</button>`}
          ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
        </div>`)}
  <//>`;
}
