// Signing in with a link sent by email. This is the local version, with a link
// and a cookie of our own. Supabase's comes in chunk 10.
import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { asSystem } from './db.ts';
import { siteAddress } from './site.ts';

if ((process.env.SIGN_IN || 'local') !== 'local') {
  throw new Error('SIGN_IN can only be "local" until Supabase is connected.');
}

export type Person = {
  id: string;
  signInId: string; // For asPerson.
  kind: 'candidate' | 'company' | 'admin';
  name: string;
  email: string;
  companyId: string | null; // Company people only, like the name after it.
  companyName: string | null;
};

const cookie = 'session';
const newToken = () => randomBytes(32).toString('base64url');
// Only this goes in the database, so reading the database lets nobody in.
const scramble = (token: string) => createHash('sha256').update(token).digest('hex');

// Null if nobody has this address, or if it has had five links in the last hour.
// Send the link to the address given back here, never to the one that was typed.
// The database may treat two different letters as the same one.
export async function makeLink(email: string): Promise<{ to: string; link: string } | null> {
  const token = newToken();
  const to = await asSystem(async (db) => {
    // Holds the person's row, so that links asked for at the same moment are counted in turn.
    const { rows: [person] } = await db.query(
      'select id, email from app.person where lower(email) = lower($1) for update', [email.trim()]);
    if (!person) return null;
    const { rowCount } = await db.query(
      `insert into app.sign_in_link (person_id, token_hash) select $1, $2
       where (select count(*) from app.sign_in_link
              where person_id = $1 and made_at > now() - interval '1 hour') < 5`,
      [person.id, scramble(token)]);
    return rowCount === 1 ? (person.email as string) : null;
  });
  return to ? { to, link: `${siteAddress()}/sign-in/link?token=${token}` } : null;
}

// Signs in whoever the link belongs to. False if it has been used or is over an hour old.
export async function useLink(token: string): Promise<boolean> {
  const session = newToken();
  const worked = await asSystem(async (db) => {
    const { rows: [link] } = await db.query(
      `update app.sign_in_link set used_at = now()
       where token_hash = $1 and used_at is null and made_at > now() - interval '1 hour'
       returning person_id`, [scramble(token)]);
    if (!link) return false;
    await db.query(
      `with person as (
         update app.person set sign_in_id = coalesce(sign_in_id, gen_random_uuid())
         where id = $1 returning sign_in_id
       )
       insert into local.session (token_hash, sign_in_id) select $2, sign_in_id from person`,
      [link.person_id, scramble(session)]);
    return true;
  });
  if (worked) await keep(session);
  return worked;
}

async function keep(session: string) {
  await signOut(); // Whoever was signed in on this browser before.
  // Not marked "secure", because this version only ever runs on http://localhost.
  (await cookies()).set(cookie, session, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60 });
}

// For the start page, where a company creates its account. Someone who has an
// account already gets an ordinary link to sign in. Null if there have been too
// many: five an hour for one address, and 50 an hour for new addresses together,
// so that nobody can use the page to email strangers.
export async function makeStartLink(typed: string): Promise<{ to: string; link: string; isNew: boolean } | null> {
  const email = typed.trim();
  const known = await asSystem((db) => db.query('select from app.person where lower(email) = lower($1)', [email]));
  if (known.rowCount) {
    const made = await makeLink(email);
    return made && { ...made, isNew: false };
  }
  const token = newToken();
  const made = await asSystem(async (db) => {
    // One at a time, so that links asked for at the same moment are counted in turn.
    await db.query(`select pg_advisory_xact_lock(hashtext('app.sign_up'))`);
    await db.query(`delete from app.sign_up where made_at < now() - interval '1 day'`);
    const { rows: [{ mine, all }] } = await db.query(
      `select count(*) filter (where lower(email) = lower($1))::int as mine, count(*)::int as all
       from app.sign_up where made_at > now() - interval '1 hour'`, [email]);
    if (mine >= 5 || all >= 50) return false;
    await db.query('insert into app.sign_up (email, token_hash) values ($1, $2)', [email, scramble(token)]);
    return true;
  });
  return made ? { to: email, link: `${siteAddress()}/start/link?token=${token}`, isNew: true } : null;
}

const goodStart = `token_hash = $1 and made_at > now() - interval '1 hour'`;
export const startLinkWorks = (token: string): Promise<boolean> => asSystem(async (db) =>
  (await db.query(`select from app.sign_up where ${goodStart}`, [scramble(token)])).rowCount === 1);

// Creates the company and its first person, and signs them in. Nothing is made
// before this, so an address that never follows its link leaves nothing behind.
// Gives back the admin's addresses, for telling them.
export async function createAccount(token: string, { name, company }: { name: string; company: string }):
  Promise<{ email: string; admins: string[] } | { problem: 'old link' | 'has an account' }> {
  const session = newToken();
  try {
    const made = await asSystem(async (db) => {
      const { rows: [link] } = await db.query(`select email from app.sign_up where ${goodStart} for update`, [scramble(token)]);
      if (!link) return null;
      const { rows: [{ id }] } = await db.query('insert into app.company (name) values ($1) returning id', [company]);
      await db.query(
        `with person as (
           insert into app.person (sign_in_id, kind, company_id, name, email)
           values (gen_random_uuid(), 'company', $1, $2, $3) returning sign_in_id
         )
         insert into local.session (token_hash, sign_in_id) select $4, sign_in_id from person`,
        [id, name, link.email, scramble(session)]);
      await db.query('delete from app.sign_up where lower(email) = lower($1)', [link.email]);
      const admins = await db.query(`select email from app.person where kind = 'admin'`);
      return { email: link.email as string, admins: admins.rows.map((r) => r.email as string) };
    });
    if (!made) return { problem: 'old link' };
    await keep(session);
    return made;
  } catch (e) {
    // Such as when a colleague added them to a team in the meantime.
    if ((e as { code?: string }).code === '23505') return { problem: 'has an account' };
    throw e;
  }
}

export async function currentPerson(): Promise<Person | null> {
  const token = (await cookies()).get(cookie)?.value;
  if (!token) return null;
  const { rows: [person] } = await asSystem((db) => db.query(
    `select p.id, p.sign_in_id as "signInId", p.kind, p.name, p.email,
            p.company_id as "companyId", c.name as "companyName"
     from local.session s join app.person p using (sign_in_id) left join app.company c on c.id = p.company_id
     where s.token_hash = $1 and s.made_at > now() - interval '7 days'`, [scramble(token)]));
  return person ?? null;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(cookie)?.value;
  if (!token) return;
  await asSystem((db) => db.query('delete from local.session where token_hash = $1', [scramble(token)]));
  jar.delete(cookie);
}
