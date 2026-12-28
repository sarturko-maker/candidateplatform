// A company creating its own account.
import { randomUUID } from 'node:crypto';
import { beforeEach, expect, test, vi } from 'vitest';
import { asSystem } from '@/lib/db';
import { createAccount, currentPerson, makeStartLink, startLinkWorks } from '@/lib/sign-in';
import { newPerson } from '../world';

// Stands in for one browser's cookies.
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
const clear = () => asSystem((db) => db.query('delete from app.sign_up'));
beforeEach(async () => {
  jar.clear();
  await clear();
});

const newAddress = () => `${randomUUID()}@people.example`;
const tokenIn = (made: { link: string } | null) => new URL(made!.link).searchParams.get('token')!;
const age = (email: string, by: string) => asSystem((db) => db.query(
  'update app.sign_up set made_at = made_at - $2::interval where email = $1', [email, by]));
const kept = async (email: string) => (await asSystem((db) => db.query('select from app.sign_up where email = $1', [email]))).rowCount;
const details = { name: 'Nia Example', company: 'Wexcombe Legal' };

test('a new address becomes a company with its trial, waiting for approval, and is signed in', async () => {
  const email = newAddress();
  const made = await makeStartLink(`  ${email} `);
  expect(made).toMatchObject({ to: email, isNew: true });
  expect(made!.link).toMatch(/^http:\/\/localhost:3100\/start\/link\?/);
  const token = tokenIn(made);
  expect(await startLinkWorks(token)).toBe(true); // Looking doesn't use it up.
  const admin = await asSystem((db) => newPerson(db, 'admin'));
  const created = await createAccount(token, details);
  expect(created).toMatchObject({ email });
  expect('admins' in created && created.admins).toContain(admin.email);
  const me = await currentPerson();
  expect(me).toMatchObject({ email, kind: 'company', name: 'Nia Example', companyName: 'Wexcombe Legal' });
  const { rows } = await asSystem((db) => db.query(
    `select approved_at, candidates_allowed, candidates_invited from app.company where id = $1`, [me!.companyId]));
  expect(rows).toEqual([{ approved_at: null, candidates_allowed: 5, candidates_invited: 0 }]);
  expect(await kept(email)).toBe(0);
});

test('a link makes one account, even when pressed three times at once', async () => {
  const email = newAddress();
  const token = tokenIn(await makeStartLink(email));
  const results = await Promise.all([1, 2, 3].map(() => createAccount(token, details)));
  expect(results.filter((r) => 'email' in r)).toHaveLength(1);
  const { rowCount } = await asSystem((db) => db.query('select from app.person where email = $1', [email]));
  expect(rowCount).toBe(1);
  expect(await startLinkWorks(token)).toBe(false);
});

test('a link works for an hour, and a made-up one never does', async () => {
  const email = newAddress();
  const token = tokenIn(await makeStartLink(email));
  await age(email, '59 minutes 50 seconds');
  expect(await startLinkWorks(token)).toBe(true);
  await age(email, '10 seconds');
  for (const wrong of [token, '', 'x', `${token}x`]) {
    expect(await startLinkWorks(wrong)).toBe(false);
    expect(await createAccount(wrong, details)).toEqual({ problem: 'old link' });
  }
  expect(jar.size).toBe(0);
});

test('someone who has an account gets an ordinary link to sign in, and no second account', async () => {
  const person = await asSystem((db) => newPerson(db, 'candidate'));
  const made = await makeStartLink(person.email.toUpperCase());
  expect(made).toMatchObject({ to: person.email, isNew: false });
  expect(made!.link).toContain('/sign-in/link?');
  expect(await kept(person.email)).toBe(0);
});

test('an address that gets an account in the meantime doesn’t get another', async () => {
  const email = newAddress();
  const token = tokenIn(await makeStartLink(email));
  await asSystem((db) => db.query(`insert into app.person (kind, name, email) values ('candidate', 'Kit', $1)`, [email]));
  expect(await createAccount(token, details)).toEqual({ problem: 'has an account' });
  const { rowCount } = await asSystem((db) => db.query(
    'select from app.company c where name = $1 and not exists (select from app.person where company_id = c.id)', [details.company]));
  expect(rowCount).toBe(0); // No company is left with nobody in it.
});

test('each address gets five links an hour, even when asked for all at once', async () => {
  const email = newAddress();
  const links = await Promise.all(Array.from({ length: 12 }, (_, i) => makeStartLink(i % 2 ? email : email.toUpperCase())));
  expect(links.filter(Boolean)).toHaveLength(5);
});

test('new addresses get 50 links an hour between them, and people with accounts still get theirs', async () => {
  await asSystem((db) => db.query(
    `insert into app.sign_up (email, token_hash) select n || '@people.example', gen_random_uuid()::text from generate_series(1, 49) n`));
  expect(await makeStartLink(newAddress())).not.toBeNull();
  expect(await makeStartLink(newAddress())).toBeNull();
  const person = await asSystem((db) => newPerson(db, 'candidate'));
  expect(await makeStartLink(person.email)).not.toBeNull();
});

test('an address that never used its link is forgotten after a day', async () => {
  const email = newAddress();
  await makeStartLink(email);
  await age(email, '1 day');
  await makeStartLink(newAddress());
  expect(await kept(email)).toBe(0);
});

test('nothing in the database can be used to create an account', async () => {
  const email = newAddress();
  const token = tokenIn(await makeStartLink(email));
  const { rows } = await asSystem((db) => db.query('select * from app.sign_up where email = $1', [email]));
  expect(JSON.stringify(rows)).not.toContain(token);
});
