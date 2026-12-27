// Wipes the database that DATABASE_URL names and builds it again from db/.
import { readdirSync, readFileSync } from 'node:fs';
import { asSystem } from '../lib/db.ts';

const folder = new URL('../db/', import.meta.url);
const read = (name: string) => readFileSync(new URL(name, folder), 'utf8');

export async function rebuild({ sampleData }: { sampleData: boolean }) {
  const { hostname } = new URL(process.env.DATABASE_URL ?? 'missing://not-set');
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    throw new Error(`Refusing to wipe a database that isn't on this computer (${hostname}).`);
  }
  const numbered = readdirSync(folder).filter((name) => /^\d{3}-.+\.sql$/.test(name)).sort();
  const files = ['local-only.sql', ...numbered, ...(sampleData ? ['sample-data.sql'] : [])];
  await asSystem(async (db) => {
    await db.query('drop schema if exists app, auth, local cascade');
    for (const name of files) await db.query(read(name));
  });
}
