import { describe, it, expect } from 'vitest';
import { freshDb, als, migration, FAMILIE, FREMD } from './helpers.js';

const LESER = { sub: '22222222-2222-2222-2222-222222222222', email: 'zwei@example.org', role: 'authenticated' };
const M = '0011_kosten_ein_traeger.sql';

describe('Migration 0011: ein Kostenträger', () => {
  it('füllt budget als Summe, setzt Haken aus der Partei, merkt gemeinsame Belege zur Prüfung vor', async () => {
    const db = await freshDb({ bis: M });
    const { rows: [g] } = await db.query(`insert into kosten_gewerke(bereich, name, budget_wir, budget_eltern, budget_gemeinsam)
      values ('Ausbau','Bad',1000,2000,300) returning id`);
    const b = async (partei, extra = '') => (await db.query(`insert into kosten_belege(gewerk_id, betrag, partei${extra ? ', geloescht_am' : ''})
      values ($1, 10, $2${extra ? ', now()' : ''}) returning id`, [g.id, partei])).rows[0].id;
    const eltern = await b('eltern'); const wir = await b('wir'); const gem = await b('gemeinsam'); await b('gemeinsam', 'geloescht');
    await migration(db, M);
    const { rows: [n] } = await db.query(`select budget, zur_verpflichtung from kosten_gewerke_aktiv where id = $1`, [g.id]);
    expect(Number(n.budget)).toBe(3300);
    expect(n.zur_verpflichtung).toBe(false);
    const haken = Object.fromEntries((await db.query(`select id, zur_verpflichtung from kosten_belege_aktiv`)).rows.map((r) => [r.id, r.zur_verpflichtung]));
    expect(haken).toEqual({ [eltern]: true, [wir]: false, [gem]: null });
    const e = Object.fromEntries((await db.query(`select schluessel, wert from kosten_einstellungen`)).rows.map((r) => [r.schluessel, r.wert]));
    expect(e.verpflichtung_pruefen).toEqual([gem]);
    expect(Number(e.zuschuss_moeglich)).toBe(0);
  });

  it('von den Eltern selbst bezahlte Belege und Erwerb zählen nicht zur Verpflichtung und kommen nicht auf die Prüfliste', async () => {
    const db = await freshDb({ bis: M });
    const gw = async (bereich) => (await db.query(`insert into kosten_gewerke(bereich, name) values ($1, $1) returning id`, [bereich])).rows[0].id;
    const ausbau = await gw('Ausbau'); const erwerb = await gw('Erwerb');
    const b = async (gewerk, partei, von) => (await db.query(`insert into kosten_belege(gewerk_id, betrag, partei, bezahlt_von)
      values ($1, 10, $2, $3) returning id`, [gewerk, partei, von])).rows[0].id;
    const selbst = await b(ausbau, 'eltern', 'eltern'); const kauf = await b(erwerb, 'eltern', 'wir');
    const kaufGem = await b(erwerb, 'gemeinsam', 'wir'); const gem = await b(ausbau, 'gemeinsam', 'wir');
    await migration(db, M);
    const haken = Object.fromEntries((await db.query(`select id, zur_verpflichtung from kosten_belege_aktiv`)).rows.map((r) => [r.id, r.zur_verpflichtung]));
    expect(haken).toEqual({ [selbst]: false, [kauf]: false, [kaufGem]: false, [gem]: null });
    const { rows: [e] } = await db.query(`select wert from kosten_einstellungen where schluessel = 'verpflichtung_pruefen'`);
    expect(e.wert).toEqual([gem]);
  });

  it('Zuschüsse: Bearbeiter schreibt, Leser liest nur, Fremde sehen nichts, gelöschte fallen aus der Sicht', async () => {
    const db = await freshDb();
    await db.query(`insert into erlaubte_nutzer(email, kosten) values ($1, 'bearbeiten'), ($2, 'lesen')`, [FAMILIE.email, LESER.email]);
    await als(db, FAMILIE, async (tx) => {
      await tx.query(`insert into kosten_zuschuesse(datum, betrag, notiz) values ('2026-12-01', 5000, 'erste Rate')`);
      await tx.query(`insert into kosten_zuschuesse(betrag, geloescht_am) values (1, now())`);
    });
    const leser = await als(db, LESER, (tx) => tx.query(`select betrag, erstellt_von from kosten_zuschuesse_aktiv`));
    expect(leser.rows.map((r) => Number(r.betrag))).toEqual([5000]);
    expect(leser.rows[0].erstellt_von).toBe(FAMILIE.sub);
    await expect(als(db, LESER, (tx) => tx.query(`insert into kosten_zuschuesse(betrag) values (1)`))).rejects.toThrow(/row-level security/);
    const fremd = await als(db, FREMD, (tx) => tx.query(`select count(*)::int n from kosten_zuschuesse`));
    expect(fremd.rows[0].n).toBe(0);
    const { rows } = await db.query(`select count(*)::int n from aenderungen where tabelle = 'kosten_zuschuesse'`);
    expect(rows[0].n).toBeGreaterThan(0);
  });
});
