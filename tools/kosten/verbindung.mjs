// Gemeinsame Verbindung für die Kosten-Werkzeuge auf dem PC: liest tools/export/.env (dieselben Zugangsdaten wie der Export).
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export function ladeEnv() {
  const datei = join(dirname(fileURLToPath(import.meta.url)), '..', 'export', '.env');
  if (existsSync(datei)) for (const z of readFileSync(datei, 'utf8').split(/\r?\n/)) {
    const m = z.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/); if (m) process.env[m[1]] ??= m[2].replace(/^"|"$/g, '');
  }
  process.env.SUPABASE_SECRET_KEY ??= process.env.SUPABASE_SERVICE_ROLE_KEY;
}

const env = (k) => { if (!process.env[k]) throw new Error(`Fehlt in tools/export/.env: ${k}`); return process.env[k]; };

/** Datenbank (Secret key, umgeht RLS) und R2-Speicher. */
export async function verbinde() {
  ladeEnv();
  const { createClient } = await import('@supabase/supabase-js');
  const { AwsClient } = await import('aws4fetch');
  const sb = createClient(env('SUPABASE_URL'), env('SUPABASE_SECRET_KEY'), { auth: { persistSession: false } });
  const r2 = new AwsClient({ accessKeyId: env('R2_ACCESS_KEY_ID'), secretAccessKey: env('R2_SECRET_ACCESS_KEY'), service: 's3', region: 'auto' });
  const basis = `${(process.env.R2_ENDPOINT ?? `https://${env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com`).replace(/\/+$/, '')}/${env('R2_BUCKET')}`;
  const url = (key) => `${basis}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const pruefe = ({ data, error }) => { if (error) throw error; return data; };
  const db = {
    async list(t) {
      const rows = [];
      for (let von = 0; ; von += 1000) {
        const d = pruefe(await sb.from(t).select('*').range(von, von + 999));
        rows.push(...d); if (d.length < 1000) return rows;
      }
    },
    insert: async (t, row) => pruefe(await sb.from(t).insert(row).select().single()),
    update: async (t, id, patch) => pruefe(await sb.from(t).update(patch).eq('id', id).select().single()),
    upsertEinstellung: async (schluessel, wert) => pruefe(await sb.from('kosten_einstellungen').upsert({ schluessel, wert }, { onConflict: 'schluessel' })),
  };
  const storage = {
    async put(key, bytes, type) {
      const r = await r2.fetch(url(key), { method: 'PUT', body: bytes, headers: { 'Content-Type': type } });
      if (!r.ok) throw new Error(`Hochladen ${key}: ${r.status}`);
    },
  };
  return { db, storage };
}

export const argument = (name) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : undefined; };
export const schalter = (name) => process.argv.includes(`--${name}`);
