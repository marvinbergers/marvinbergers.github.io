import { describe, it, expect, beforeEach } from 'vitest';
import { freshDb, als, FAMILIE, FREMD } from './helpers.js';

const LESER = { sub: '22222222-2222-2222-2222-222222222222', email: 'zwei@example.org', role: 'authenticated' };
let db;
beforeEach(async () => {
  db = await freshDb();
  await db.query(`insert into erlaubte_nutzer(email, kosten) values ($1, 'bearbeiten'), ($2, 'lesen')`, [FAMILIE.email, LESER.email]);
});

const neuesGewerk = (tx) => tx.query(`insert into kosten_gewerke(bereich, name, budget_wir) values ('Ausbau','Estrich',3000) returning id`);

describe('Kosten-Rechte', () => {
  it('Bearbeiter legt an, ändert und löscht; Verlauf und Standardfelder', async () => {
    await als(db, FAMILIE, async (tx) => {
      const { rows: [g] } = await neuesGewerk(tx);
      await tx.query(`insert into kosten_belege(gewerk_id, betrag, partei) values ($1, 100, 'wir')`, [g.id]);
      await tx.query(`update kosten_gewerke set budget_wir = 3500 where id = $1`, [g.id]);
      const { rows: [r] } = await tx.query(`select erstellt_von, budget_wir from kosten_gewerke_aktiv where id = $1`, [g.id]);
      expect(r.erstellt_von).toBe(FAMILIE.sub);
      expect(Number(r.budget_wir)).toBe(3500);
      await tx.query(`update kosten_einstellungen set wert = '135000' where schluessel = 'topf_wir'`);
    });
    const { rows } = await db.query(`select aktion from aenderungen where tabelle like 'kosten_%' and von is not null order by id`);
    expect(rows.map((r) => r.aktion)).toEqual(['insert', 'insert', 'update', 'update']);
  });

  it('Leser sieht alles, kann aber nichts schreiben', async () => {
    await als(db, FAMILIE, (tx) => neuesGewerk(tx));
    await als(db, LESER, async (tx) => {
      expect((await tx.query(`select count(*)::int n from kosten_gewerke_aktiv`)).rows[0].n).toBe(1);
      expect((await tx.query(`select count(*)::int n from kosten_einstellungen`)).rows[0].n).toBeGreaterThan(5);
      const u = await tx.query(`update kosten_gewerke set budget_wir = 1`);
      expect(u.affectedRows ?? 0).toBe(0);
      const e = await tx.query(`update kosten_einstellungen set wert = '1' where schluessel = 'topf_wir'`);
      expect(e.affectedRows ?? 0).toBe(0);
      expect((await tx.query(`select darf_kosten_bearbeiten() d`)).rows[0].d).toBe(false);
    });
    await expect(als(db, LESER, (tx) => neuesGewerk(tx))).rejects.toThrow(/row-level security/);
    await expect(als(db, LESER, (tx) => tx.query(`insert into kosten_belege(betrag) values (1)`))).rejects.toThrow(/row-level security/);
    const { rows: [g] } = await db.query(`select budget_wir from kosten_gewerke`);
    expect(Number(g.budget_wir)).toBe(3000);
  });

  it('Fremde und anon sehen nichts', async () => {
    await als(db, FAMILIE, (tx) => neuesGewerk(tx));
    for (const c of [FREMD, null]) {
      await als(db, c, async (tx) => {
        const r = await tx.query(`select count(*)::int n from kosten_gewerke`).catch(() => ({ rows: [{ n: 0 }] }));
        expect(r.rows[0].n).toBe(0);
      });
    }
    await expect(als(db, FREMD, (tx) => neuesGewerk(tx))).rejects.toThrow(/row-level security/);
  });

  it('extern_id verhindert Doppelungen; Partei und Status werden geprüft', async () => {
    await als(db, FAMILIE, async (tx) => {
      await tx.query(`insert into kosten_belege(extern_id, betrag) values ('D-1', 5)`);
    });
    await expect(als(db, FAMILIE, (tx) => tx.query(`insert into kosten_belege(extern_id, betrag) values ('D-1', 5)`))).rejects.toThrow(/duplicate|unique/);
    await expect(als(db, FAMILIE, (tx) => tx.query(`insert into kosten_belege(partei) values ('nachbarn')`))).rejects.toThrow(/check/);
    await expect(als(db, FAMILIE, (tx) => tx.query(`insert into kosten_angebote(status) values ('vielleicht')`))).rejects.toThrow(/check/);
  });

  it('Spartipps: Bearbeiter legt an, niemand ändert', async () => {
    await als(db, FAMILIE, (tx) => tx.query(`insert into kosten_spartipps(tipps) values ('[]')`));
    await expect(als(db, FAMILIE, (tx) => tx.query(`update kosten_spartipps set modell = 'x'`))).rejects.toThrow(/permission/);
    await expect(als(db, LESER, (tx) => tx.query(`insert into kosten_spartipps(tipps) values ('[]')`))).rejects.toThrow(/row-level security/);
  });
});
