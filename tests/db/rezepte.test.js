import { describe, it, expect, beforeAll } from 'vitest';
import { freshDb, als, migration, FAMILIE, FREMD } from './helpers.js';

const A = { sub: '33333333-3333-3333-3333-333333333333', email: 'koch@example.org', role: 'authenticated' };
const B = { sub: '44444444-4444-4444-4444-444444444444', email: 'koch2@example.org', role: 'authenticated' };
let db; let id;
const q = (wer, sql, p = []) => als(db, wer, (tx) => tx.query(sql, p));

beforeAll(async () => {
  db = await freshDb({ bis: '0015_rezepte.sql' });
  await db.exec(`create schema storage; grant usage on schema storage to authenticated;
    create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects(bucket_id text, name text); alter table storage.objects enable row level security;
    grant all on storage.objects to authenticated;`);
  await migration(db, '0015_rezepte.sql');
  await db.query(`insert into erlaubte_nutzer(email) values ($1)`, [FAMILIE.email]);
  await db.query(`insert into rezepte_nutzer values ($1, 'Eins'), ($2, 'Zwei')`, [A.email.toUpperCase(), B.email]);
  id = (await q(A, `insert into rezepte(titel) values ('Suppe') returning id`)).rows[0].id;
});

describe('Rezepte: Zugriff', () => {
  it('beide Köche sehen und ändern alles', async () => {
    expect((await q(B, `update rezepte set titel = 'Eintopf' returning geaendert_von`)).rows[0].geaendert_von).toBe(B.sub);
  });
  it('nur Bautagebuch-Nutzer und Fremde sehen nichts und schreiben nichts', async () => {
    for (const wer of [FAMILIE, FREMD]) {
      for (const t of ['rezepte', 'rezepte_nutzer', 'rezept_bewertungen', 'rezept_notizen']) expect((await q(wer, `select * from ${t}`)).rows).toHaveLength(0);
      await expect(q(wer, `insert into rezepte(titel) values ('x')`)).rejects.toThrow();
      await expect(q(wer, `insert into storage.objects values ('rezepte', 'x.jpg')`)).rejects.toThrow();
    }
  });
  it('Köche haben keinen Zugriff aufs Bautagebuch, Rezepte stehen nicht im Familien-Verlauf', async () => {
    expect((await q(A, `select * from erlaubte_nutzer`)).rows).toHaveLength(0);
    expect((await q(FAMILIE, `select * from aenderungen where tabelle like 'rezept%'`)).rows).toHaveLength(0);
  });
  it('bewerten nur für sich, Name kommt aus der Liste', async () => {
    const { rows: [b] } = await q(A, `insert into rezept_bewertungen(rezept_id, name, sterne) values ($1, 'Falsch', 5) returning *`, [id]);
    expect(b).toMatchObject({ nutzer_id: A.sub, name: 'Eins' });
    await expect(q(A, `insert into rezept_bewertungen(rezept_id, nutzer_id) values ($1, $2)`, [id, B.sub])).rejects.toThrow();
    expect((await q(B, `update rezept_bewertungen set sterne = 1 returning *`)).rows).toHaveLength(0);
  });
  it('Notizen gemeinsam, nicht umschreibbar; Liste und Löschen gesperrt', async () => {
    await q(A, `insert into rezept_notizen(rezept_id, text) values ($1, 'weniger Chili')`, [id]);
    await expect(q(B, `update rezept_notizen set text = 'x'`)).rejects.toThrow();
    expect((await q(B, `delete from rezept_notizen returning name`)).rows).toEqual([{ name: 'Eins' }]);
    await expect(q(A, `delete from rezepte`)).rejects.toThrow();
    await expect(q(A, `insert into rezepte_nutzer values ('z@example.org', 'Z')`)).rejects.toThrow();
  });
  it('Fotospeicher: privat, nur eigener Bucket', async () => {
    expect((await db.query(`select public from storage.buckets`)).rows).toEqual([{ public: false }]);
    await q(B, `insert into storage.objects values ('rezepte', 'x.jpg')`);
    await expect(q(B, `insert into storage.objects values ('anders', 'x.jpg')`)).rejects.toThrow();
  });
  it('Link nur mit http(s)', async () => { await expect(q(A, `update rezepte set quell_link = 'javascript:alert(1)'`)).rejects.toThrow(); });
});
