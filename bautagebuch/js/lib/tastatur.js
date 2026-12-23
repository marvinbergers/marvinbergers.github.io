// Bildschirmtastatur am Handy: sie legt sich über die Seite, ohne sie zu verkleinern.
// Solange sie offen ist, trägt <html> die Klasse „tastatur“ und die Maße des sichtbaren Bereichs; das CSS setzt Pop-ups darüber.

/** Ist die Tastatur offen? Nur wenn in ein Feld geschrieben wird und nicht herangezoomt ist. */
export const tastaturOffen = ({ scale, hoehe, sichtHoehe, feld }) => !!feld && scale < 1.05 && hoehe - sichtHoehe > 120;

export function beobachteTastatur(win = window) {
  const sicht = win.visualViewport;
  if (!sicht) return;
  const w = win.document.documentElement;
  const feld = () => { const f = win.document.activeElement; return f?.matches?.('input, select, textarea') ? f : null; };
  const pruefen = () => {
    const an = tastaturOffen({ scale: sicht.scale, hoehe: w.clientHeight, sichtHoehe: sicht.height, feld: feld() });
    w.classList.toggle('tastatur', an);
    if (!an) return;
    w.style.setProperty('--sicht-oben', `${sicht.offsetTop}px`);
    w.style.setProperty('--sicht-hoehe', `${sicht.height}px`);
  };
  // Das Feld, in dem geschrieben wird, zwischen Kopf und Unterkante des Pop-ups rollen.
  const zeigen = () => {
    const f = feld(); const b = f?.closest('.blatt');
    if (!b || !w.classList.contains('tastatur')) return;
    const oben = b.querySelector('.blatt-zug').getBoundingClientRect().bottom + 6;
    const unten = b.getBoundingClientRect().bottom - 10;
    const z = (f.closest('label') ?? f).getBoundingClientRect();
    if (z.top < oben || z.height > unten - oben) b.scrollTop += z.top - oben;
    else if (z.bottom > unten) b.scrollTop += z.bottom - unten;
  };
  sicht.addEventListener('resize', () => { pruefen(); zeigen(); });
  sicht.addEventListener('scroll', pruefen);
  win.document.addEventListener('focusin', () => { pruefen(); setTimeout(zeigen, 60); });
  win.document.addEventListener('focusout', () => setTimeout(pruefen, 60));
}
