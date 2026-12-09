// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { mount, html, flush, type } from './helpers.js';
import { Hilfe } from '../../bautagebuch/js/ui/Hilfe.js';
import { HILFE } from '../../bautagebuch/js/lib/hilfe.js';
import { Seitenkopf } from '../../bautagebuch/js/ui/Seitenkopf.js';

const settle = async () => { for (let i = 0; i < 4; i++) await flush(); };
beforeEach(() => { document.body.innerHTML = ''; location.hash = '#/hilfe'; sessionStorage.clear(); });
const gruppen = (el) => [...el.querySelectorAll('.h-gruppe h2')].map((h) => h.textContent);

describe('Hilfe-Seite', () => {
  it('Titel, Suchfeld oben, alle Einträge gruppiert nach Bereich', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    expect(el.querySelector('h1').textContent).toBe('Hilfe');
    expect(el.querySelector('input[type=search]')).not.toBeNull();
    expect(gruppen(el)).toEqual(['Grundriss', 'Tagebuch', 'Eingang', 'Gewerke', 'Kosten', 'Einstellungen']);
    expect(el.querySelectorAll('.h-eintrag')).toHaveLength(HILFE.length);
    expect(el.querySelector('.h-eintrag summary')).not.toBeNull();
    expect(el.querySelector('.h-eintrag p')).not.toBeNull();
  });

  it('zeigt erst nur die Überschriften; ein Tipp klappt den Text auf und wieder zu', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    const eintraege = [...el.querySelectorAll('details.h-eintrag')];
    expect(eintraege).toHaveLength(HILFE.length);
    expect(eintraege.every((d) => !d.open)).toBe(true);
    expect(eintraege[0].querySelector('summary').textContent).toBe(HILFE[0].titel);
    eintraege[0].querySelector('summary').click(); await settle();
    expect(eintraege[0].open).toBe(true);
    expect(eintraege[1].open).toBe(false);
    eintraege[0].querySelector('summary').click(); await settle();
    expect(eintraege[0].open).toBe(false);
  });

  it('bei einer Suche sind die Treffer aufgeklappt, ohne Suche wieder zu', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    await type(el.querySelector('input[type=search]'), 'papierkorb');
    expect([...el.querySelectorAll('details.h-eintrag')].every((d) => d.open)).toBe(true);
    await type(el.querySelector('input[type=search]'), '');
    expect([...el.querySelectorAll('details.h-eintrag')].every((d) => !d.open)).toBe(true);
  });

  it('Tippen filtert; leere Gruppen verschwinden', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    await type(el.querySelector('input[type=search]'), 'papierkorb');
    const n = el.querySelectorAll('.h-eintrag').length;
    expect(n).toBeGreaterThan(0);
    expect(n).toBeLessThan(HILFE.length);
    for (const e of el.querySelectorAll('.h-eintrag')) expect(e.textContent.toLowerCase()).toContain('papierkorb');
  });

  it('keine Treffer → „Nichts gefunden“', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    await type(el.querySelector('input[type=search]'), 'xyzzy');
    expect(el.querySelectorAll('.h-eintrag')).toHaveLength(0);
    expect(el.textContent).toContain('Nichts gefunden');
  });

  it('?bereich=kosten stellt Kosten nach oben', async () => {
    location.hash = '#/hilfe?bereich=kosten';
    const el = mount(html`<${Hilfe} />`); await settle();
    expect(gruppen(el)[0]).toBe('Kosten');
  });

  it('Zurück führt auf die Seite, von der die Hilfe geöffnet wurde', async () => {
    sessionStorage.setItem('bautagebuch-vorher', '#/kosten?seite=belege');
    const el = mount(html`<${Hilfe} />`); await settle();
    const vorher = history.length;
    el.querySelector('button.zurueck').click(); await settle();
    expect(location.hash).toBe('#/kosten?seite=belege');
    expect(history.length).toBe(vorher); // ersetzt die Hilfe im Verlauf – Zurück-Taste springt nicht wieder hinein
  });

  it('Zurück ohne Verlauf führt auf den Grundriss', async () => {
    const el = mount(html`<${Hilfe} />`); await settle();
    el.querySelector('button.zurueck').click(); await settle();
    expect(location.hash).toBe('#/grundriss');
  });
});

describe('„?“ in der Kopfzeile', () => {
  it('Seitenkopf hat Hilfe und Zahnrad in einer Pille, mit Bereich', async () => {
    const el = mount(html`<${Seitenkopf} titel="Tagebuch" bereich="tagebuch" />`); await settle();
    const pille = el.querySelector('.kopf-rechts');
    expect(pille.querySelector('a.hilfe-knopf').getAttribute('href')).toBe('#/hilfe?bereich=tagebuch');
    expect(pille.querySelector('a.einstellungen').getAttribute('href')).toBe('#/einrichtung');
  });
  it('ohne Zahnrad bleibt das „?“', async () => {
    const el = mount(html`<${Seitenkopf} titel="Einstellungen" zahnrad=${false} bereich="einstellungen" />`); await settle();
    expect(el.querySelector('a.hilfe-knopf')).not.toBeNull();
    expect(el.querySelector('a.einstellungen')).toBeNull();
  });
});
