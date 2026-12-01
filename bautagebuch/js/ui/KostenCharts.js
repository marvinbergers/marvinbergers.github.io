// Diagramme für die Kosten – schlicht, ohne Bibliothek.
// Balken als HTML (sauber skalierend, runde Enden), Verlauf als SVG mit Fadenkreuz.
// Farben: eine Farbfamilie für die Stufen (bezahlt dunkel → geplant hell), frei grau, überplant rot (+ Text).
import { html } from '../vendor/htm.js';
import { useState, useRef } from '../vendor/preact.js';
import { formatEuro, datumDe } from '../lib/kosten.js';

export const STUFEN = [
  { key: 'bezahlt', label: 'bezahlt' },
  { key: 'beauftragt', label: 'beauftragt' },
  { key: 'geplant', label: 'geplant' },
  { key: 'frei', label: 'frei' },
];
const AMPEL = { gruen: ['✓', 'im Budget'], gelb: ['!', 'knapp über'], rot: ['▲', 'über Budget'], neutral: ['·', 'ohne Budget'] };

/** Kleiner Hover-Hinweis für Balken und Punkte. */
function useTipp() {
  const [tipp, setTipp] = useState(null);
  const rahmen = useRef(null);
  const bind = (text) => ({
    onPointerMove: (e) => {
      const r = rahmen.current?.getBoundingClientRect(); if (!r) return;
      setTipp({ text, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width });
    },
    onPointerLeave: () => setTipp(null),
    title: text,
  });
  const anzeige = tipp && html`<div class="k-tipp" role="tooltip"
    style=${`left:${Math.min(Math.max(tipp.x, 70), tipp.w - 70)}px;top:${tipp.y}px`}>${tipp.text}</div>`;
  return { rahmen, bind, anzeige };
}

export function Legende({ ueber = true }) {
  return html`<div class="k-legende">
    ${STUFEN.map((s) => html`<span><i class=${`k-farbe k-${s.key}`}></i>${s.label}</span>`)}
    ${ueber && html`<span><i class="k-farbe k-ueber"></i>überplant</span>`}
    <span><i class="k-budgetstrich"></i>Budget</span>
  </div>`;
}

export function Ampel({ wert }) {
  const [i, t] = AMPEL[wert] ?? AMPEL.neutral;
  return html`<span class=${`k-ampel k-ampel-${wert}`}><b aria-hidden="true">${i}</b> ${t}</span>`;
}

/** Gestapelter Balken bezahlt/beauftragt/geplant/frei mit Budgetstrich; max = gemeinsame Skala. */
export function StufenBalken({ stufen, budget, prognose, max, bind = () => ({}), name = '' }) {
  const skala = max > 0 ? max : 1;
  const pct = (v) => `${Math.max(0, (v / skala) * 100)}%`;
  const teile = [];
  let x = 0;
  for (const s of ['bezahlt', 'beauftragt', 'geplant']) {
    const v = Math.max(0, stufen[s]);
    if (v > 0) teile.push({ key: s, x, w: v, text: `${name}: ${s} ${formatEuro(v)}` });
    x += v;
  }
  const frei = budget - prognose;
  if (frei > 0) teile.push({ key: 'frei', x, w: frei, text: `${name}: frei ${formatEuro(frei)}` });
  // Überplant: der Teil der Prognose jenseits des Budgets wird rot nachgezeichnet.
  const ueber = prognose > budget && budget >= 0 ? { x: Math.max(0, budget), w: prognose - Math.max(0, budget) } : null;
  return html`<div class="k-balken" role="img" aria-label=${`${name} Budget ${formatEuro(budget)}, Prognose ${formatEuro(prognose)}`}>
    ${teile.map((t) => html`<div class=${`k-seg k-${t.key}`} style=${`left:${pct(t.x)};width:${pct(t.w)}`} ...${bind(t.text)}></div>`)}
    ${ueber && html`<div class="k-seg k-ueber" style=${`left:${pct(ueber.x)};width:${pct(ueber.w)}`}
      ...${bind(`${name}: überplant ${formatEuro(ueber.w)}`)}></div>`}
    ${budget > 0 && html`<div class="k-budgetlinie" style=${`left:${pct(budget)}`}></div>`}
  </div>`;
}

/** Ein Balken je Topf. */
export function ToepfeDiagramm({ toepfe }) {
  const { rahmen, bind, anzeige } = useTipp();
  const sichtbar = toepfe.filter((t) => t.key !== 'reserve' && (t.budget || t.prognose));
  const max = Math.max(1, ...sichtbar.map((t) => Math.max(t.budget, t.prognose)));
  const reserve = toepfe.find((t) => t.key === 'reserve');
  return html`<section class="karte k-diagramm" ref=${rahmen}>
    <h3>Töpfe</h3>
    ${sichtbar.map((t) => {
      const frei = t.stufen.frei;
      return html`<div class="k-zeile" data-topf=${t.key}>
        <div class="k-zeilenkopf"><b>${t.name}</b>
          <span class=${frei < 0 ? 'k-minus' : 'k-plus'}>${frei < 0 ? `${formatEuro(-frei)} überplant` : `${formatEuro(frei)} frei`}</span></div>
        <${StufenBalken} stufen=${t.stufen} budget=${t.budget} prognose=${t.prognose} max=${max} bind=${bind} name=${t.name} />
        <div class="k-zahlen">Prognose ${formatEuro(t.prognose)} von ${formatEuro(t.budget)} · bezahlt ${formatEuro(t.bezahlt)}</div>
      </div>`;
    })}
    ${reserve && html`<p class="hinweis klein">Reserve (nicht verplant): <b>${formatEuro(reserve.budget)}</b></p>`}
    <${Legende} />
    ${anzeige}
  </section>`;
}

/** Budget gegen Prognose je Bereich. */
export function BereicheDiagramm({ bereiche }) {
  const { rahmen, bind, anzeige } = useTipp();
  const max = Math.max(1, ...bereiche.map((b) => Math.max(b.budget, b.prognose)));
  return html`<section class="karte k-diagramm" ref=${rahmen}>
    <h3>Nach Bereich</h3>
    ${bereiche.map((b) => html`<div class="k-zeile kompakt" data-bereich=${b.name}>
      <div class="k-zeilenkopf"><span>${b.name}</span><span class="k-zahlen">${formatEuro(b.prognose)} / ${formatEuro(b.budget)}</span></div>
      <${StufenBalken} stufen=${b.stufen} budget=${b.budget} prognose=${b.prognose} max=${max} bind=${bind} name=${b.name} />
    </div>`)}
    ${anzeige}
  </section>`;
}

/** Gewerke sortiert nach größter Überschreitung, mit Ampel. */
export function GewerkeListe({ gewerke, onWahl, begrenzt = 0 }) {
  const { rahmen, bind, anzeige } = useTipp();
  const sortiert = [...gewerke].filter((g) => g.budget || g.prognose || g.ist)
    .sort((a, b) => b.abweichung - a.abweichung || b.prognose - a.prognose);
  const zeigen = begrenzt ? sortiert.slice(0, begrenzt) : sortiert;
  const max = Math.max(1, ...sortiert.map((g) => Math.max(g.budget, g.prognose)));
  return html`<div class="k-gewerke" ref=${rahmen}>
    ${zeigen.map((g) => html`<button class="k-gewerk" data-gewerk=${g.id} onClick=${() => onWahl?.(g)}>
      <div class="k-zeilenkopf"><b>${g.name}</b><${Ampel} wert=${g.ampel} /></div>
      <${StufenBalken} stufen=${g.stufen} budget=${g.budget} prognose=${g.prognose} max=${max} bind=${bind} name=${g.name} />
      <div class="k-zahlen">${formatEuro(g.prognose)} von ${formatEuro(g.budget)}
        ${g.abweichung > 0.5 ? html` · <span class="k-minus">+${formatEuro(g.abweichung)}</span>` : g.abweichung < -0.5 ? html` · <span class="k-plus">${formatEuro(-g.abweichung)} frei</span>` : ''}</div>
    </button>`)}
    ${begrenzt > 0 && sortiert.length > begrenzt && html`<p class="hinweis klein">… und ${sortiert.length - begrenzt} weitere unter „Gewerke“.</p>`}
    ${anzeige}
  </div>`;
}

/** Geldabfluss: bezahlt kumuliert (durchgezogen), offene Fälligkeiten (gestrichelt). Fadenkreuz beim Überfahren. */
export function AbflussDiagramm({ abfluss, budget }) {
  const [hover, setHover] = useState(null);
  const box = useRef(null);
  const alle = [...abfluss.punkte, ...abfluss.ausblick];
  if (!alle.length) return html`<section class="karte k-diagramm"><h3>Geldabfluss</h3><p class="hinweis">Noch keine bezahlten Belege.</p></section>`;
  const t = (d) => Date.parse(d);
  const t0 = t(alle[0].datum); const t1 = Math.max(t(alle.at(-1).datum), t0 + 86_400_000);
  const yMax = Math.max(1, ...alle.map((p) => p.summe)) * 1.1;
  const X = (d) => ((t(d) - t0) / (t1 - t0)) * 100;
  const Y = (v) => 100 - (v / yMax) * 100;
  const pfad = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.datum).toFixed(2)},${Y(p.summe).toFixed(2)}`).join(' ');
  // Stufenlinie: Summe bleibt bis zur nächsten Zahlung gleich.
  const stufen = (pts) => pts.flatMap((p, i) => (i ? [{ datum: p.datum, summe: pts[i - 1].summe }, p] : [p]));
  const bez = stufen(abfluss.punkte);
  const aus = abfluss.ausblick.length ? stufen([abfluss.punkte.at(-1) ?? { datum: abfluss.ausblick[0].datum, summe: 0 }, ...abfluss.ausblick]) : [];
  function move(e) {
    const r = box.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 100;
    let best = null;
    for (const p of alle) { const d = Math.abs(X(p.datum) - x); if (!best || d < best.d) best = { d, p }; }
    setHover(best?.p ?? null);
  }
  const ticks = [0, 0.5, 1].map((f) => f * (yMax / 1.1));
  return html`<section class="karte k-diagramm">
    <h3>Geldabfluss</h3>
    <div class="k-linie" ref=${box} onPointerMove=${move} onPointerLeave=${() => setHover(null)}>
      ${ticks.map((v) => html`<div class="k-gitter" style=${`top:${Y(v)}%`}><span>${formatEuro(v)}</span></div>`)}
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path class="k-pfad" d=${pfad(bez)} vector-effect="non-scaling-stroke" />
        ${aus.length > 1 && html`<path class="k-pfad k-ausblick" d=${pfad(aus)} vector-effect="non-scaling-stroke" />`}
      </svg>
      ${hover && html`<div class="k-fadenkreuz" style=${`left:${X(hover.datum)}%`}></div>
        <div class="k-punkt" style=${`left:${X(hover.datum)}%;top:${Y(hover.summe)}%`}></div>
        <div class="k-tipp" role="tooltip" style=${`left:clamp(70px, ${X(hover.datum)}%, calc(100% - 70px));top:${Y(hover.summe)}%`}>
          ${datumDe(hover.datum)}: ${formatEuro(hover.summe)}${abfluss.ausblick.includes(hover) ? ' (mit offenen)' : ''}</div>`}
    </div>
    <div class="k-achse"><span>${datumDe(alle[0].datum)}</span><span>${datumDe(alle.at(-1).datum)}</span></div>
    <div class="k-legende"><span><i class="k-strich"></i>bezahlt (summiert)</span>${aus.length > 1 && html`<span><i class="k-strich gestrichelt"></i>inkl. offener Rechnungen</span>`}
      ${budget > 0 && html`<span>Gesamtbudget ${formatEuro(budget)}</span>`}</div>
  </section>`;
}
