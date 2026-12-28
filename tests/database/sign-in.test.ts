import { randomUUID } from 'node:crypto';
import { beforeEach, expect, test, vi } from 'vitest';
import { asSystem } from '@/lib/db';
import { isEmail } from '@/lib/forms';
import { currentPerson, makeLink, signOut, useLink } from '@/lib/sign-in';

// Stands in for one browser's cookies.
const jar = new Map<string, string>();
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (name: string) => void jar.delete(name),
  }),
}));
beforeEach(() => jar.clear());

async function newAdmin() {
  const email = `${randomUUID()}@people.example`;
  const { rows: [{ id }] } = await asSystem((db) => db.query(
    `insert into app.person (kind, name, email) values ('admin', 'Alex Example', $1) returning id`, [email]));
  return { id: id as string, email };
}
const tokenIn = (made: { link: string } | null) => new URL(made!.link).searchParams.get('token')!;
const age = (personId: string, by: string) => asSystem((db) => db.query(
  'update app.sign_in_link set made_at = made_at - $2::interval where person_id = $1', [personId, by]));

test('a link signs its owner in, once', async () => {
  const { id, email } = await newAdmin();
  const token = tokenIn(await makeLink(email));
  expect(await currentPerson()).toBeNull();
  expect(await useLink(token)).toBe(true);
  expect(await currentPerson()).toMatchObject({ id, email, kind: 'admin', name: 'Alex Example', companyId: null });

  jar.clear();
  expect(await useLink(token)).toBe(false);
  expect(jar.size).toBe(0);
});

test('pressing the button twice at the same moment uses the link once', async () => {
  const token = tokenIn(await makeLink((await newAdmin()).email));
  expect((await Promise.all([useLink(token), useLink(token), useLink(token)])).filter(Boolean)).toHaveLength(1);
});

test('a link works for an hour', async () => {
  const { id, email } = await newAdmin();
  const [first, second] = [tokenIn(await makeLink(email)), tokenIn(await makeLink(email))];
  await age(id, '59 minutes 50 seconds');
  expect(await useLink(first)).toBe(true);
  jar.clear();
  await age(id, '10 seconds');
  expect(await useLink(second)).toBe(false);
  expect(await currentPerson()).toBeNull();
});

test('a made-up or changed link does nothing', async () => {
  const token = tokenIn(await makeLink((await newAdmin()).email));
  for (const wrong of ['', 'x', token.slice(1), `${token}x`, token.toUpperCase()]) expect(await useLink(wrong)).toBe(false);
  expect(jar.size).toBe(0);
});

test('capitals and spaces in the address don’t matter, and an unknown address gets no link', async () => {
  const { email } = await newAdmin();
  expect(await makeLink(`  ${email.toUpperCase()} `)).toMatchObject({ to: email });
  expect(await makeLink(`${randomUUID()}@people.example`)).toBeNull();
  expect(await makeLink('%')).toBeNull();
});

test('each address gets five links an hour, even when asked for all at once', async () => {
  const { id, email } = await newAdmin();
  const links = await Promise.all(Array.from({ length: 12 }, () => makeLink(email)));
  expect(links.filter(Boolean)).toHaveLength(5);
  expect(await makeLink(email)).toBeNull();
  await age(id, '1 hour');
  expect(await makeLink(email)).not.toBeNull();
});

test('a link goes to our own address, whatever address the request came to', async () => {
  expect((await makeLink((await newAdmin()).email))!.link).toMatch(/^http:\/\/localhost:3100\/sign-in\/link\?/);
});

test('a look-alike address never gets someone else’s link', async () => {
  const { email } = await newAdmin();
  // Some databases read this capital İ as a plain i.
  const lookAlike = email.replace('people.example', 'people.example'.replace('l', 'İ'));
  for (const typed of [lookAlike, email.replace('example', 'examplE')]) {
    expect((await makeLink(typed))?.to ?? email).toBe(email);
  }
  expect(isEmail(lookAlike)).toBe(false);
  expect(isEmail(email)).toBe(true);
});

test('signing out ends it on the server too, so an old cookie is no use', async () => {
  await useLink(tokenIn(await makeLink((await newAdmin()).email)));
  const old = new Map(jar);
  await signOut();
  expect(jar.size).toBe(0);
  for (const [name, value] of old) jar.set(name, value);
  expect(await currentPerson()).toBeNull();
});

test('a sign-in lasts a week, and ends when the person is removed', async () => {
  const { id, email } = await newAdmin();
  await useLink(tokenIn(await makeLink(email)));
  const { signInId } = (await currentPerson())!;
  const back = (by: string) => asSystem((db) => db.query(
    'update local.session set made_at = made_at - $2::interval where sign_in_id = $1', [signInId, by]));
  await back('6 days 23 hours');
  expect(await currentPerson()).not.toBeNull();
  await back('1 hour');
  expect(await currentPerson()).toBeNull();

  await useLink(tokenIn(await makeLink(email)));
  expect((await currentPerson())!.signInId).toBe(signInId); // The same one every time.
  await asSystem((db) => db.query('delete from app.person where id = $1', [id]));
  expect(await currentPerson()).toBeNull();
});

test('nothing in the database can be used to sign in', async () => {
  const token = tokenIn(await makeLink((await newAdmin()).email));
  await useLink(token);
  const { rows } = await asSystem((db) => db.query(
    `select token_hash as t from app.sign_in_link union all select token_hash from local.session`));
  const kept = rows.map((r) => r.t);
  for (const secret of [token, ...jar.values()]) expect(kept).not.toContain(secret);
});
