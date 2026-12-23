// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mount, html, flush, click, byText } from './helpers.js';
import { Trash } from '../../bautagebuch/js/ui/Trash.js';
import { History } from '../../bautagebuch/js/ui/History.js';
import { FotoAnsicht } from '../../bautagebuch/js/ui/FotoAnsicht.js';
import { ApiContext } from '../../bautagebuch/js/data/api.js';
import { createMemoryApi } from '../../bautagebuch/js/data/memory.js';

const settle = async () => { for (let i = 0; i < 6; i++) await flush(); };
const TAG = 86_400_000;
beforeEach(() => { document.body.innerHTML = ''; });

describe('Löschen', () => {
  it('Foto löschen = in den Papierkorb (kein endgültiges Löschen)', async () => {
    const api = createMemoryApi({ seed: { fotos: [{ id: 'f1', sha256: '1', tag: '2027-03-17' }] } });
    const upd = vi.spyOn(api, 'update');
    const onClose = vi.fn();
    const el = mount(html`<${ApiContext.Provider} value=${api}><${FotoAnsicht} foto=${{ id: 'f1', tag: '2027-03-17' }} onClose=${onClose} /><//>`);
    await settle();
    await click(byText(el, 'button', 'Löschen'));
    await click(el.querySelector('.bestaetigung button.gefahr'));
    expect(upd).toHaveBeenCalledWith('fotos', 'f1', expect.objectContaining({ geloescht_am: expect.any(String) }));
    expect(await api.list('fotos')).toHaveLength(0);
    expect(await api.listDeleted('fotos')).toHaveLength(1);
    expect(onClose).toHaveBeenCalled();
  });
});

describe('Gewerk/Phase nachträglich ändern', () => {
  it('zeigt den aktuellen Stand und speichert die Änderung', async () => {
    const api = createMemoryApi({ seed: { fotos: [{ id: 'f1', sha256: '1', tag: '2027-03-17', gewerk_id: null, phase_id: 'p1' }] } });
    const gewerke = [{ id: 'g1', bereich: 'Technik', name: 'Elektro' }]; const phasen = [{ id: 'p1', name: 'Rohbau' }, { id: 'p2', name: 'Installation' }];
    const onChanged = vi.fn();
    const el = mount(html`<${ApiContext.Provider} value=${api}><${FotoAnsicht} foto=${(await api.list('fotos'))[0]} gewerke=${gewerke} phasen=${phasen} onClose=${() => {}} onChanged=${onChanged} /><//>`);
    await settle();
    expect(el.textContent).toContain('Rohbau');
    await click(byText(el, 'button', 'Gewerk/Phase ändern'));
    expect(el.querySelector('.phasen button[data-id="p1"]').getAttribute('aria-pressed')).toBe('true'); // aktueller Stand
    await click(byText(el, '.gewerke button', 'Elektro'));
    await click(byText(el, '.phasen button', 'Installation'));
    await click(byText(el, '.picker button', 'Speichern'));
    await settle();
    expect((await api.list('fotos'))[0]).toMatchObject({ gewerk_id: 'g1', phase_id: 'p2' });
    expect(onChanged).toHaveBeenCalled();
    expect(el.textContent).toContain('Elektro · Installation');
  });
});

describe('Papierkorb', () => {
  it('zeigt Gelöschtes der letzten 90 Tage und stellt wieder her', async () => {
    const jetzt = new Date('2027-06-01T10:00:00Z');
    const api = createMemoryApi({ now: () => jetzt, seed: {
      stellen: [{ id: 's1', name: 'Bad – Ostwand', geloescht_am: new Date(jetzt - 5 * TAG).toISOString() },
                { id: 's2', name: 'Uralt', geloescht_am: new Date(jetzt - 91 * TAG).toISOString() }],
      tag_abschnitte: [{ id: 'a1', text: 'Estrich geliefert', geloescht_am: new Date(jetzt - 1 * TAG).toISOString() }],
    } });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Trash} /><//>`);
    await settle();
    expect(el.textContent).toContain('Bad – Ostwand');
    expect(el.textContent).toContain('Estrich geliefert');
    expect(el.textContent).not.toContain('Uralt');
    await click(el.querySelector('[data-restore="stellen:s1"]'));
    await settle();
    expect((await api.list('stellen')).map((s) => s.id)).toEqual(['s1']);
    expect(el.textContent).not.toContain('Bad – Ostwand');
  });
});

describe('Verlauf', () => {
  it('zeigt Fassungen neueste zuerst mit Namen', async () => {
    const api = createMemoryApi({ me: { id: 'u1' }, seed: { personen: [{ name: 'Person A', nutzer_id: 'u1' }] } });
    const a = await api.insert('tag_abschnitte', { text: 'erste Fassung' });
    await api.update('tag_abschnitte', a.id, { text: 'zweite Fassung' });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${History} id=${a.id} feld="text" /><//>`);
    await settle();
    const eintraege = [...el.querySelectorAll('.verlauf li')].map((li) => li.textContent);
    expect(eintraege[0]).toContain('zweite Fassung');
    expect(eintraege[1]).toContain('erste Fassung');
    expect(eintraege[0]).toContain('Person A');
  });
});

describe('Papierkorb: Kosten', () => {
  it('gelöschte Belege, Angebote, Kosten-Gewerke und Zuschüsse erscheinen und lassen sich wiederherstellen', async () => {
    const weg = new Date().toISOString();
    const api = createMemoryApi({ seed: {
      kosten_belege: [{ id: 'kb', firma: 'Fliesen Nord', betrag: 120, geloescht_am: weg }],
      kosten_angebote: [{ id: 'ka', firma: 'Dach Süd', betrag: 900, geloescht_am: weg }],
      kosten_gewerke: [{ id: 'kg', name: 'Bodenbelag', bereich: 'Ausbau', geloescht_am: weg }],
      kosten_zuschuesse: [{ id: 'kz', betrag: 5000, datum: '2026-12-01', geloescht_am: weg }],
      kosten_fristen: [{ id: 'kf', gewerk_id: 'kg', datum: '2027-01-31', text: 'Angebote einholen', geloescht_am: weg }],
    } });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Trash} /><//>`);
    await settle();
    for (const t of ['Fliesen Nord', 'Dach Süd', 'Bodenbelag', '5.000', 'Angebote einholen']) expect(el.textContent).toContain(t);
    await click(el.querySelector('[data-restore="kosten_zuschuesse:kz"]'));
    await settle();
    expect((await api.list('kosten_zuschuesse')).map((x) => x.id)).toEqual(['kz']);
  });
});

describe('Papierkorb-Kopf', () => {
  it('Zurück führt auf die Einstellungen', async () => {
    const api = createMemoryApi({ seed: {} });
    const el = mount(html`<${ApiContext.Provider} value=${api}><${Trash} /><//>`);
    await settle();
    const z = el.querySelector('a.pille.zurueck');
    expect(z.getAttribute('href')).toBe('#/einrichtung');
    expect(z.getAttribute('aria-label')).toBe('Zurück zu Einstellungen');
    expect(el.querySelector('h1').textContent).toBe('Papierkorb');
  });
});
