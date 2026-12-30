import { describe, it, expect, beforeAll } from 'vitest';
import { freshDb, als, FAMILIE } from './helpers.js';

const KOCH = { sub: '33333333-3333-3333-3333-333333333333', email: 'koch@example.org', role: 'authenticated' };
const [S1, S2, S3] = [1, 2, 3].map((n) => `0b9f2c1e-1111-4222-8333-00000000000${n}`);
let db;
const q = (wer, sql, p = []) => als(db, wer, (tx) => tx.query(sql, p));
const neu = (wer, s) => q(wer, `insert into bring_freigaben(schluessel, titel, portionen, zutaten) values ($1, 'Einkauf', 2, array['1 Ei'])`, [s]);
const anon = (s) => db.transaction(async (tx) => { await tx.exec('set local role anon'); return tx.query('select bring_freigabe($1) as f', [s]); });

beforeAll(async () => {
  db = await freshDb();
  await db.query(`insert into erlaubte_nutzer(email) values ($1)`, [FAMILIE.email]);
  await db.query(`insert into rezepte_nutzer values ($1, 'Eins')`, [KOCH.email]);
  await neu(KOCH, S1);
});

describe('Bring-Freigaben', () => {
  it('ohne Anmeldung nur mit Schlüssel lesbar, die Tabelle bleibt zu', async () => {
    expect((await anon(S1)).rows[0].f).toEqual({ titel: 'Einkauf', portionen: 2, zutaten: ['1 Ei'] });
    expect((await anon(S2)).rows[0].f).toBeNull();
    await expect(db.transaction(async (tx) => { await tx.exec('set local role anon'); await tx.query('select * from bring_freigaben'); })).rejects.toThrow(/permission denied/);
    await expect(q(KOCH, 'select * from bring_freigaben')).rejects.toThrow(/permission denied/);
  });
  it('nur Köche legen an, den Ablauf bestimmt niemand', async () => {
    await expect(neu(FAMILIE, S2)).rejects.toThrow(/row-level security/);
    await expect(q(KOCH, `insert into bring_freigaben(schluessel, titel, portionen, zutaten, laeuft_ab) values ($1, 'x', 2, array['1 Ei'], 'infinity')`, [S2])).rejects.toThrow(/permission denied/);
  });
  it('nach 24 Stunden weg', async () => {
    await db.query(`update bring_freigaben set laeuft_ab = now() - interval '1 minute' where schluessel = $1`, [S1]);
    expect((await anon(S1)).rows[0].f).toBeNull();
    await neu(KOCH, S3);
    expect((await db.query('select schluessel from bring_freigaben')).rows).toEqual([{ schluessel: S3 }]);
  });
});
