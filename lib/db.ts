import { Pool, type PoolClient } from 'pg';

const { DATABASE_URL, DATABASE_CA } = process.env;
const shared = globalThis as unknown as { pool?: Pool };
const pool = (shared.pool ??= new Pool({
  connectionString: DATABASE_URL,
  ssl: DATABASE_CA ? { ca: DATABASE_CA } : undefined, // Supabase's certificate
  max: 5,
}));
// Without this, losing a connection that nobody is using stops the whole site.
if (!pool.listenerCount('error')) {
  pool.on('error', (e) => console.error('Lost a database connection:', e.message));
}

async function run<T>(signInId: string | null, rules: boolean, work: (db: PoolClient) => Promise<T>) {
  const db = await pool.connect();
  try {
    await db.query('begin');
    if (rules) {
      await db.query(`select set_config('request.jwt.claims', $1, true)`,
        [signInId ? JSON.stringify({ sub: signInId, role: 'authenticated' }) : '']);
      await db.query('set local role authenticated');
    }
    const result = await work(db);
    await db.query('commit');
    return result;
  } catch (e) {
    await db.query('rollback');
    throw e;
  } finally {
    db.release();
  }
}

// What a signed-in person does. The database applies its access rules.
export const asPerson = <T>(signInId: string, work: (db: PoolClient) => Promise<T>) => {
  if (!signInId) throw new Error('Not signed in');
  return run(signInId, true, work);
};
// What anyone may see, signed in or not. The access rules apply here too, and
// treat everyone as a stranger.
export const asAnyone = <T>(work: (db: PoolClient) => Promise<T>) => run(null, true, work);
// Sign-in, timed jobs and the admin's tools only. No access rules apply.
export const asSystem = <T>(work: (db: PoolClient) => Promise<T>) => run(null, false, work);
