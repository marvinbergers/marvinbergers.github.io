import { describe, it, expect } from 'vitest';
import { freshDb, als, FAMILIE, FREMD } from './helpers.js';
const LESER = { sub: '22222222-2222-2222-2222-222222222222', email: 'zwei@example.org', role: 'authenticated' };
async function start() {
  const db = await freshDb();
  await db.query(`insert into erlaubte_nutzer(email, kosten) values ($1, 'bearbeiten'), ($2, 'lesen')`, [FAMILIE.email, LESER.email]);
  await db.query(`insert into onedrive_zugang(client_id, refresh_token) values ('c', 'verschluesselt')`);
  const { rows: [z] } = await db.query(`insert into onedrive_dateien(item_id, name, stand, fehler) values ('i', 'RE.pdf', 'pruefen', 'x') returning id`);
  return { db, id: z.id };
}
const stand = (db, wer) => als(db, wer, (tx) => tx.query('select onedrive_stand() s')).then((r) => r.rows[0].s);

describe('Migration 0014: OneDrive', () => {
  it('Zugang und Merkliste sind für die App unsichtbar', async () => {
    const { db } = await start();
    for (const wer of [FAMILIE, FREMD, null]) for (const t of ['onedrive_zugang', 'onedrive_dateien']) await expect(als(db, wer, (tx) => tx.query(`select * from ${t}`))).rejects.toThrow(/permission denied/);
    for (const f of ['onedrive_sperre()', 'onedrive_anstossen()', `onedrive_einrichten('a','b')`]) await expect(als(db, FAMILIE, (tx) => tx.query(`select ${f}`))).rejects.toThrow(/permission denied/);
  });
  it('Stand ohne Zugangsdaten, nur für die Familie', async () => {
    const { db } = await start();
    const s = await stand(db, LESER);
    expect(s).toMatchObject({ verbunden: true, offen: [{ name: 'RE.pdf', fehler: 'x' }] });
    expect(JSON.stringify(s)).not.toContain('verschluesselt');
    expect(await stand(db, FREMD)).toBe(null);
  });
  it('erledigt darf nur, wer Kosten bearbeitet', async () => {
    const { db, id } = await start();
    const ab = (wer) => als(db, wer, (tx) => tx.query('select onedrive_erledigt($1)', [id]));
    await expect(ab(LESER)).rejects.toThrow(/nicht erlaubt/);
    await ab(FAMILIE);
    expect((await stand(db, FAMILIE)).offen).toEqual([]);
  });
  it('Sperre lässt nur einen Lauf zu und verfällt', async () => {
    const { db } = await start();
    const n = async () => (await db.query('select * from onedrive_sperre()')).rows.length;
    expect([await n(), await n()]).toEqual([1, 0]);
    await db.query(`update onedrive_zugang set lauf_seit = now() - interval '6 minutes'`);
    expect(await n()).toBe(1);
  });
});
