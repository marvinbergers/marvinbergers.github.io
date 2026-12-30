import { describe, it, expect, beforeAll } from 'vitest';
import { freshDb, als, FAMILIE } from './helpers.js';

const KOCH = { sub: '33333333-3333-3333-3333-333333333333', email: 'koch@example.org', role: 'authenticated' };
const KOCH2 = { sub: '44444444-4444-4444-4444-444444444444', email: 'koch2@example.org', role: 'authenticated' };
let db; let rezept;
const q = (wer, sql, p = []) => als(db, wer, (tx) => tx.query(sql, p));

beforeAll(async () => {
  db = await freshDb();
  await db.query(`insert into erlaubte_nutzer(email) values ($1)`, [FAMILIE.email]);
  await db.query(`insert into rezepte_nutzer values ($1, 'Eins'), ($2, 'Zwei')`, [KOCH.email, KOCH2.email]);
  rezept = (await q(KOCH, `insert into rezepte(titel) values ('Suppe') returning id`)).rows[0].id;
  await q(KOCH, `insert into wochenplan(datum, rezept_id, portionen) values ('2026-12-31', $1, 4)`, [rezept]);
});

describe('Wochenplan', () => {
  it('gemeinsam für die Köche', async () => {
    expect((await q(KOCH2, `update wochenplan set portionen = 3 returning portionen, datum::text`)).rows).toEqual([{ portionen: 3, datum: '2026-12-31' }]);
    await expect(q(KOCH, `update wochenplan set portionen = 21`)).rejects.toThrow();
  });
  it('sonst niemand', async () => {
    expect((await q(FAMILIE, `select * from wochenplan`)).rows).toEqual([]);
    expect((await q(FAMILIE, `delete from wochenplan returning id`)).rows).toEqual([]);
    await expect(q(FAMILIE, `insert into wochenplan(datum, rezept_id) values ('2026-12-31', $1)`, [rezept])).rejects.toThrow(/row-level security/);
    await expect(db.transaction(async (tx) => { await tx.exec('set local role anon'); await tx.query('select * from wochenplan'); })).rejects.toThrow(/permission denied/);
    expect((await q(KOCH2, `delete from wochenplan returning id`)).rows).toHaveLength(1);
  });
});
