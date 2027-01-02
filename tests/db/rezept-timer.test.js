import { describe, it, expect, beforeAll } from 'vitest';
import { freshDb, als, FAMILIE } from './helpers.js';

const KOCH = { sub: '33333333-3333-3333-3333-333333333333', email: 'koch@example.org', role: 'authenticated' };
const KOCH2 = { sub: '44444444-4444-4444-4444-444444444444', email: 'koch2@example.org', role: 'authenticated' };
const A = 'aaaaaaaa-0000-0000-0000-000000000001'; const B = 'aaaaaaaa-0000-0000-0000-000000000002';
let db;
const q = (wer, sql, p = []) => als(db, wer, (tx) => tx.query(sql, p));
const stelle = (wer, id, sek, o = {}) => q(wer, `select rezept_timer_stellen($1, $2, 'Schritt 1', $3, $4, $5, $6)`,
  [id, sek, o.weg ?? '#/kochen/x:2/1', o.endpoint ?? 'https://web.push.apple.com/abc', 'B'.repeat(87), 'a'.repeat(22)]);
const ids = async () => (await db.query('select id from rezept_timer order by id')).rows.map((r) => r.id);

beforeAll(async () => {
  db = await freshDb();
  await db.query(`insert into erlaubte_nutzer(email) values ($1)`, [FAMILIE.email]);
  await db.query(`insert into rezepte_nutzer values ($1, 'Eins'), ($2, 'Zwei')`, [KOCH.email, KOCH2.email]);
});

describe('Timer-Nachricht', () => {
  it('nur für Köche und nur an Push-Dienste', async () => {
    await expect(stelle(FAMILIE, A, 60)).rejects.toThrow(/nicht erlaubt/);
    await expect(stelle(null, A, 60)).rejects.toThrow(/permission denied/);
    for (const endpoint of ['http://web.push.apple.com/a', 'https://example.org/a', 'https://web.push.apple.com@example.org/a', 'https://web.push.apple.com.example.org/', 'https://169.254.169.254/'])
      await expect(stelle(KOCH, A, 60, { endpoint }), endpoint).rejects.toThrow(/endpoint/);
    await expect(stelle(KOCH, A, 60, { weg: 'https://example.org' })).rejects.toThrow(/weg/);
    await expect(stelle(KOCH, A, 90001)).rejects.toThrow(/ungültig/);
  });
  it('Zugang und Timer sind in der App nicht lesbar, Abholen geht nur am Server', async () => {
    for (const sql of ['select * from rezept_timer', 'select * from rezept_push_zugang', 'select rezept_timer_faellig()', 'select rezept_timer_anstossen()'])
      await expect(q(KOCH, sql), sql).rejects.toThrow(/permission denied/);
  });
  it('doppelt senden schadet nicht, fällige kommen genau einmal, fremde lassen sich nicht löschen', async () => {
    await stelle(KOCH, A, 2); await stelle(KOCH, A, 2); await stelle(KOCH, B, 600);
    await q(KOCH2, 'select rezept_timer_weg($1)', [[A, B]]);
    expect(await ids()).toEqual([A, B]);
    expect((await db.query('select id from rezept_timer_faellig()')).rows).toEqual([{ id: A }]);
    expect((await db.query('select id from rezept_timer_faellig()')).rows).toEqual([]);
    await q(KOCH, 'select rezept_timer_weg($1)', [[B]]);
    expect(await ids()).toEqual([]);
  });
  it('höchstens 30 je Person', async () => {
    for (let i = 10; i < 40; i++) await stelle(KOCH, `bbbbbbbb-0000-0000-0000-0000000000${i}`, 600);
    await expect(stelle(KOCH, A, 600)).rejects.toThrow(/zu viele/);
  });
  it('Wochenplan nimmt die Nummer der App an', async () => {
    const r = (await q(KOCH, `insert into rezepte(titel) values ('Suppe') returning id`)).rows[0].id;
    const sql = `insert into wochenplan(id, datum, rezept_id, portionen) values ($1, '2027-01-02', $2, 2) on conflict (id) do nothing`;
    await q(KOCH, sql, [A, r]); await q(KOCH, sql, [A, r]);
    expect((await q(KOCH, 'select id from wochenplan')).rows).toEqual([{ id: A }]);
  });
});
