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
  if (!worked) return false;
  await signOut(); // Whoever was signed in on this browser before.
  // Not marked "secure", because this version only ever runs on http://localhost.
  (await cookies()).set(cookie, session, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 24 * 60 * 60 });
  return true;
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
