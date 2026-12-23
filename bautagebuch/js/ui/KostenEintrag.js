// Pop-up zum Anlegen und Bearbeiten von Beleg, Angebot, Gewerk und Zuschuss.
// Neuer Beleg (fotoZuerst): zuerst „Foto aufnehmen“, „Datei wählen“ oder „Ohne Foto“, dann das Formular.
// Neuer Beleg/neues Angebot mit Datei: die Edge Function „beleg-lesen“ füllt das Formular vor (nichts wird ohne „Speichern“ gespeichert).
import { html } from '../vendor/htm.js';
import { useState, useRef } from '../vendor/preact.js';
import { Blatt } from './Blatt.js';
import { Bestaetigung } from './Bestaetigung.js';
import { Symbol } from './symbole.js';
import { pickFile } from './capture.js';
import { Formular, angebotFelder, belegFelder, gewerkFelder, zuschussFelder, dateiHochladen, DokumentKnopf } from './KostenFormulare.js';
import { nachtragIds } from './KostenGewerk.js';
import { vorbereiten, anfrage } from '../lib/belegLesen.js';

const ARTEN = {
  beleg: { tabelle: 'kosten_belege', neu: 'Neuer Beleg', felder: (c) => belegFelder(c.gewerke, c.angebote), datei: true,
    start: (c) => ({ art: 'Rechnung', datum: c.heute, geprueft: true, zur_verpflichtung: null }), titel: (x) => x.firma || 'Beleg' },
  angebot: { tabelle: 'kosten_angebote', neu: 'Neues Angebot', felder: (c) => angebotFelder(c.gewerke), datei: true,
    start: (c) => ({ status: 'Angebot', datum: c.heute, geprueft: true }), titel: (x) => x.firma || 'Angebot' },
  gewerk: { tabelle: 'kosten_gewerke', neu: 'Neues Gewerk', felder: (c, x) => gewerkFelder(c.gewerke, x?.id),
    start: () => ({ bereich: 'Ausbau', budget: 0, status: 'eingeplant' }), titel: (x) => `${x.name} bearbeiten`, vorSpeichern: (d) => ({ ...d, budget: d.budget ?? 0 }) },
  zuschuss: { tabelle: 'kosten_zuschuesse', neu: 'Neuer Zuschuss', felder: () => zuschussFelder(),
    start: (c) => ({ datum: c.heute }), titel: () => 'Zuschuss' },
};

const LESEN_TEXT = {
  laeuft: 'Beleg wird gelesen …',
  fertig: 'Erkannte Felder sind markiert – bitte prüfen.',
  leer: 'Im Dokument war nichts zu erkennen – bitte selbst ausfüllen.',
  fehler: 'Konnte den Beleg nicht lesen – bitte selbst ausfüllen.',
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

  // Erkennung: zustand '' | 'laeuft' | 'fertig' | 'leer' | 'fehler'. Nur das Ergebnis der zuletzt gewählten Datei zählt.
  const lesbar = neu && darf && (art === 'beleg' || art === 'angebot') && !!ctx.api.belegLesen;
  const [lesen, setLesen] = useState({ zustand: '', vorschlag: null });
  const lauf = useRef(0);
  async function erkenne(f) {
    if (!lesbar || !f) return;
    const nr = ++lauf.current;
    setLesen((z) => ({ ...z, zustand: 'laeuft' }));
    try {
      if (globalThis.navigator?.onLine === false) throw new Error('offline');
      const v = await vorbereiten(f);
      if (!v) throw new Error('nicht lesbar');
      const r = await ctx.api.belegLesen(anfrage(art, v, ctx.gewerke));
      if (nr !== lauf.current) return;
      const felder = Object.fromEntries(Object.entries(r?.felder ?? {}).filter(([k]) => vorgabe[k] == null));
      setLesen({ zustand: Object.keys(felder).length ? 'fertig' : 'leer', vorschlag: felder });
    } catch {
      if (nr === lauf.current) setLesen((z) => ({ ...z, zustand: 'fehler' }));
    }
  }
  const waehle = (f) => { setDatei(f); erkenne(f); };
  async function foto(kamera) {
    const f = await pickFile(kamera ? { kamera: true } : { kamera: false, accept: 'application/pdf,image/*' });
    if (!f) return;
    waehle(f); setSchritt('formular');
  }
  const speichern = (zu) => async (d) => {
    const daten = a.vorSpeichern ? a.vorSpeichern(d) : d;
    const doc = datei ? await dateiHochladen(ctx.api, datei) : {};
    if (neu) await ctx.api.insert(a.tabelle, { ...daten, ...doc });
    else await ctx.api.update(a.tabelle, eintrag.id, { ...daten, ...doc });
    // Dokument gleich nach OneDrive legen; klappt es nicht, holt es der Zeitplan nach.
    if (datei) Promise.resolve(ctx.api.onedriveAbgleich?.()).catch(() => {});
    zu(); ctx.neu();
  };
  const heuteBezahlt = (zu) => async () => {
    try { await ctx.api.update(a.tabelle, eintrag.id, { bezahlt_am: ctx.heute }); zu(); ctx.neu(); }
    catch (err) { setFehler(`Hat nicht geklappt: ${err.message ?? err}`); }
  };
  const pruefen = (zu) => async () => {
    try { await ctx.api.update(a.tabelle, eintrag.id, { geprueft: true }); zu(); ctx.neu(); }
    catch (err) { setFehler(`Hat nicht geklappt: ${err.message ?? err}`); }
  };

  const nachtrag = art === 'beleg' && eintrag?.angebot_id && nachtragIds(ctx.angebote).has(eintrag.angebot_id);
  const extra = (zu) => html`
    ${nachtrag && html`<p><span class="k-chip nachtrag">Nachtrag</span></p>`}
    ${a.datei && !neu && html`<${DokumentKnopf} api=${ctx.api} eintrag=${eintrag} />`}
    ${a.datei && datei && html`<p class="hinweis"><${Symbol} name="dokument" size=${16} /> ${datei.name}</p>`}
    ${a.datei && darf && html`<label class="k-feld breit feld-karte k-datei"><span>${eintrag?.dokument_key || datei ? 'Dokument ersetzen' : 'Dokument (PDF oder Foto)'}</span>
      <input type="file" name="datei" accept="application/pdf,image/*" onChange=${(x) => waehle(x.target.files?.[0] ?? null)} /></label>`}
    ${lesen.zustand && html`<p class=${`k-lesen ${lesen.zustand}`} role="status">${LESEN_TEXT[lesen.zustand]}</p>`}
    <div class="k-aktionen">
      ${darf && !neu && art === 'beleg' && !eintrag.bezahlt_am && html`<button type="button" data-bezahlt onClick=${heuteBezahlt(zu)}>✓ Heute bezahlt</button>`}
      ${darf && !neu && (art === 'beleg' || art === 'angebot') && !eintrag.geprueft && html`<button type="button" data-pruefen onClick=${pruefen(zu)}>Als geprüft markieren</button>`}
    </div>`;

  return html`<${Blatt} titel=${neu ? a.neu : a.titel(eintrag)} onClose=${onClose}
    rechts=${darf && schritt === 'formular' && html`<button class="primaer" type="submit" form="k-blatt-form">Speichern</button>`}
    ueber=${(zu) => loeschFrage && html`<${Bestaetigung} titel="In den Papierkorb?" text="90 Tage wiederherstellbar."
      onAbbrechen=${() => setLoeschFrage(false)}
      onJa=${async () => {
        setLoeschFrage(false);
        try { await ctx.api.softDelete(a.tabelle, eintrag.id); zu(); ctx.neu(); }
        catch (err) { setFehler(`Löschen hat nicht geklappt: ${err.message ?? err}`); }
      }} />`}>
    ${(zu) => (schritt === 'frage'
      ? html`<div class="k-foto-frage">
          <button class="primaer" onClick=${() => foto(true)}><${Symbol} name="kamera" size=${20} /> Foto aufnehmen</button>
          <button onClick=${() => foto(false)}><${Symbol} name="dokument" size=${20} /> Datei wählen</button>
          <button onClick=${() => setSchritt('formular')}>Ohne Foto</button>
        </div>`
      : html`<div class="k-form-blatt">
          <${Formular} id="k-blatt-form" felder=${a.felder(ctx, eintrag)} wert=${neu ? { ...a.start(ctx), ...vorgabe } : eintrag} nurLesen=${!darf}
            extra=${extra(zu)} vorschlag=${lesen.vorschlag} onSave=${speichern(zu)} ohneRueckfrage=${true}
            onDelete=${loeschbar ? () => setLoeschFrage(true) : null} />
          ${fehler && html`<p class="fehler" role="alert">${fehler}</p>`}
        </div>`)}
  <//>`;
}
