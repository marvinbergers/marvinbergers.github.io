import { describe, it, expect } from 'vitest';
import { freshDb, als, migration, FAMILIE, FREMD } from './helpers.js';

const LESER = { sub: '22222222-2222-2222-2222-222222222222', email: 'zwei@example.org', role: 'authenticated' };
const M = '0013_gewerke_zeitplan.sql';

async function vorher() {
  const db = await freshDb({ bis: M });
  await db.query(`insert into erlaubte_nutzer(email, kosten) values ($1, 'bearbeiten'), ($2, 'lesen')`, [FAMILIE.email, LESER.email]);
  const id = async (sql, p = []) => (await db.query(sql, p)).rows[0].id;
  const altElektro = await id(`insert into gewerke(bereich, name, eigenleistung) values ('Technik', 'elektro', true) returning id`);
  const kElektro = await id(`insert into kosten_gewerke(bereich, name) values ('Technik', 'Elektro') returning id`);
  const tag = await id(`insert into tage(datum) values ('2026-12-01') returning id`);
  const foto = await id(`insert into fotos(gewerk_id, aufgenommen_am, tag, sha256) values ($1, now(), '2026-12-01', 'a') returning id`, [altElektro]);
  return { db, id, altElektro, kElektro, tag, foto };
}

describe('Migration 0013: Zeitplan und eine Gewerke-Liste', () => {
  it('ordnet altes Gewerk per Name zu und schreibt Fotos um', async () => {
    const { db, altElektro, kElektro, foto } = await vorher();
    await migration(db, M);
    expect((await db.query(`select gewerk_id from fotos where id = $1`, [foto])).rows[0].gewerk_id).toBe(kElektro);
    expect((await db.query(`select kosten_gewerk_id from gewerke where id = $1`, [altElektro])).rows[0].kosten_gewerk_id).toBe(kElektro);
    expect((await db.query(`select count(*)::int n from kosten_gewerke where lower(name) = 'elektro'`)).rows[0].n).toBe(1);
  });

  it('legt fehlendes Gewerk mit alter UUID an, auch gelöschte', async () => {
    const { db, id } = await vorher();
    const geruest = await id(`insert into gewerke(bereich, name, eigenleistung) values ('Sonstiges', 'Gerüstbau', true) returning id`);
    const alt = await id(`insert into gewerke(bereich, name, geloescht_am) values ('Rohbau', 'Alt', now()) returning id`);
    await migration(db, M);
    const { rows: [g] } = await db.query(`select bereich, eigenleistung from kosten_gewerke where id = $1`, [geruest]);
    expect(g).toEqual({ bereich: 'Ausbau', eigenleistung: true });
    const { rows: [a] } = await db.query(`select geloescht_am is not null as weg from kosten_gewerke where id = $1`, [alt]);
    expect(a.weg).toBe(true);
  });

  it('Trigger schreibt alte ID beim Einfügen um', async () => {
    const { db, altElektro, kElektro, tag } = await vorher();
    await migration(db, M);
    const { rows: [f] } = await db.query(`insert into fotos(gewerk_id, aufgenommen_am, tag, sha256) values ($1, now(), '2026-12-02', 'b') returning gewerk_id`, [altElektro]);
    expect(f.gewerk_id).toBe(kElektro);
    const { rows: [t] } = await db.query(`insert into tag_abschnitte(tag_id, typ, gewerk_id) values ($1, 'arbeiten', $2) returning gewerk_id`, [tag, altElektro]);
    expect(t.gewerk_id).toBe(kElektro);
  });

  it('Fristen: Familie liest, nur Kosten-Bearbeiter schreibt', async () => {
    const { db, kElektro } = await vorher();
    await migration(db, M);
    const neu = (tx) => tx.query(`insert into kosten_fristen(gewerk_id, datum, text) values ($1, '2027-01-10', 'bestellen')`, [kElektro]);
    await expect(als(db, LESER, neu)).rejects.toThrow();
    await als(db, FAMILIE, neu);
    expect((await als(db, LESER, (tx) => tx.query(`select * from kosten_fristen_aktiv`))).rows).toHaveLength(1);
    expect((await als(db, FREMD, (tx) => tx.query(`select * from kosten_fristen_aktiv`))).rows).toHaveLength(0);
  });

  it('prüft ende >= start und kennt Wochenstunden', async () => {
    const { db, kElektro } = await vorher();
    await migration(db, M);
    await expect(db.query(`update kosten_gewerke set start = '2027-05-01', ende = '2027-04-01' where id = $1`, [kElektro])).rejects.toThrow();
    await db.query(`update kosten_gewerke set start = '2027-03-01', aufwand_stunden = 120, fertig_am = null where id = $1`, [kElektro]);
    const { rows: [p] } = await db.query(`insert into personen(name, stunden_pro_woche) values ('A', 15) returning stunden_pro_woche`);
    expect(Number(p.stunden_pro_woche)).toBe(15);
    const { rows: [v] } = await db.query(`select start, aufwand_stunden from kosten_gewerke_aktiv where id = $1`, [kElektro]);
    expect(Number(v.aufwand_stunden)).toBe(120);
  });
});
