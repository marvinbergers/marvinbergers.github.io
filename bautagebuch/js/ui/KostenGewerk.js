// Pop-up zu einem Gewerk: Mehrbetrag, Ampel-Balken, Zahlen Angebot · Bezahlt · davon Nachtrag,
// Reiter Belege · Angebote · Aufteilung. Tipp auf einen Eintrag öffnet ihn zum Bearbeiten.
import { html } from '../vendor/htm.js';
import { useState } from '../vendor/preact.js';
import { Blatt } from './Blatt.js';
import { Symbol } from './symbole.js';
import { AmpelBalken, StufenBalken, Legende, STUFEN } from './KostenCharts.js';
import { EintragZeile, neuSortiert } from './KostenFormulare.js';
import { formatEuro, NACHTRAG } from '../lib/kosten.js';

const REITER = [['belege', 'Belege'], ['angebote', 'Angebote'], ['aufteilung', 'Aufteilung']];

/** IDs der Nachtrag-Angebote, damit Belege dazu ein Abzeichen bekommen. */
export const nachtragIds = (angebote) => new Set(angebote.filter((a) => NACHTRAG.includes(a.status)).map((a) => a.id));

export function GewerkBlatt({ g, ctx, onClose, onEintrag, onNeu, onBearbeiten }) {
  const [reiter, setReiter] = useState('belege');
  const roh = g.gewerk;
  const be = neuSortiert(ctx.belege.filter((b) => b.gewerk_id === g.id));
  const an = neuSortiert(ctx.angebote.filter((a) => a.gewerk_id === g.id));
  const nt = nachtragIds(ctx.angebote);
  const statusText = g.status === 'optional' ? 'optional / später' : g.status === 'enthalten' ? `in ${g.enthaltenInName ?? 'anderem Gewerk'} enthalten` : '';
  const untertitel = [roh.bereich, roh.din276 && `DIN 276: ${roh.din276}`, roh.eigenleistung && 'Eigenleistung', statusText].filter(Boolean).join(' · ');
  const mehr = g.budget > 0 ? g.prognose - g.budget : g.prognose;
  return html`<${Blatt} titel=${roh.name} untertitel=${untertitel} onClose=${onClose}>
    <div class="k-gewerk-blatt">
      ${g.aus && html`<p class="karte k-aus-hinweis">${statusText[0].toUpperCase() + statusText.slice(1)}: zählt nicht in Prognose und Gesamtsumme. Ändern unter „Gewerk bearbeiten“ → Status.</p>`}
      <p class=${`k-mehr ${mehr > 0.5 ? 'k-minus' : 'k-plus'}`}>
        ${mehr > 0.5 ? `+${formatEuro(mehr)}` : `${formatEuro(-mehr)} frei`}
        <small class="hinweis">${g.budget > 0 ? `Prognose ${formatEuro(g.prognose)} von ${formatEuro(g.budget)}` : 'ohne Budget'}</small></p>
      <${AmpelBalken} g=${g} />
      ${g.enthaelt?.length > 0 && html`<p class="hinweis klein k-enthaelt">Deckt auch ${g.enthaelt.map((x) => x.name).join(', ')} ab – deren eigene ${g.enthaelt.length > 1 ? 'Schätzungen' : 'Schätzung'} (${formatEuro(g.enthaelt.reduce((a, x) => a + x.budget, 0))}) ${g.enthaelt.length > 1 ? 'zählen' : 'zählt'} nicht mehr.</p>`}
      ${g.ueber.gesamt > 0.5 && html`<p class="hinweis klein">Überschreitung: davon Nachtrag ${formatEuro(g.ueber.davonNachtrag)}, echte Überschreitung ${formatEuro(g.ueber.echt)}</p>`}
      <div class="k-drei k-gewerk-zahlen">
        <div data-zahl="angebot"><small>${g.vergeben > 0 ? 'Auftrag' : 'Angebot'}</small><b>${formatEuro(g.vergeben > 0 ? g.vergeben : g.angebote)}</b></div>
        <div data-zahl="bezahlt"><small>Bezahlt</small><b>${formatEuro(g.bezahlt)}</b></div>
        <div data-zahl="nachtrag"><small>davon Nachtrag</small><b>${formatEuro(g.nachtrag)}</b></div>
      </div>
      <div class="k-blatt-reiter" role="tablist">
        ${REITER.map(([k, t]) => html`<button role="tab" aria-selected=${reiter === k} onClick=${() => setReiter(k)}>${t}</button>`)}
      </div>
      ${reiter === 'belege' && html`<div class="k-liste einspaltig">
        ${be.map((b) => html`<${EintragZeile} eintrag=${b} typ="beleg" nachtrag=${nt.has(b.angebot_id)} onWahl=${(x) => onEintrag?.('beleg', x)} />`)}
        ${!be.length && html`<p class="hinweis">Noch keine Belege.</p>`}</div>`}
      ${reiter === 'angebote' && html`<div class="k-liste einspaltig">
        ${an.map((a) => html`<${EintragZeile} eintrag=${a} typ="angebot" onWahl=${(x) => onEintrag?.('angebot', x)} />`)}
        ${!an.length && html`<p class="hinweis">Noch keine Angebote.</p>`}</div>`}
      ${reiter === 'aufteilung' && html`<div class="k-aufteilung">
        <${StufenBalken} stufen=${g.stufen} budget=${g.budget} prognose=${g.prognose} max=${Math.max(g.budget, g.prognose)} name=${roh.name} />
        <${Legende} />
        <table class="tabelle"><tbody>
          ${STUFEN.map((s) => html`<tr><td>${s.label}</td><td>${formatEuro(g.stufen[s.key])}</td></tr>`)}
          <tr><td><b>Budget</b></td><td><b>${formatEuro(g.budget)}</b></td></tr>
        </tbody></table>
      </div>`}
      ${roh.notiz && html`<p class="hinweis klein">${roh.notiz}</p>`}
      ${ctx.darf && html`<div class="knopfgitter k-blatt-knoepfe">
        <button onClick=${() => onNeu?.('angebot', g.id)}>＋ Angebot</button>
        <button onClick=${() => onNeu?.('beleg', g.id)}><${Symbol} name="kamera" size=${18} /> Beleg</button>
        <button onClick=${() => onBearbeiten?.(roh)}>Gewerk bearbeiten</button>
      </div>`}
    </div>
  <//>`;
}
