import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import { asPerson, asSystem } from '@/lib/db';

// A made-up company with one person in it, who has signed in before.
async function newCompany() {
  const signInId = randomUUID();
  return asSystem(async (db) => {
    const company = await db.query(
      `insert into app.company (name) values ($1) returning id`, [`Company ${signInId}`]);
    const person = await db.query(
      `insert into app.person (sign_in_id, kind, company_id, name, email)
       values ($1, 'company', $2, 'Sam Example', $3) returning id`,
      [signInId, company.rows[0].id, `${signInId}@company.example`]);
    return { signInId, id: company.rows[0].id as string, personId: person.rows[0].id as string };
  });
}

const visible = (signInId: string) => asPerson(signInId, async (db) => ({
  companies: (await db.query('select id from app.company')).rows.map((r) => r.id),
  people: (await db.query('select id from app.person')).rows.map((r) => r.id),
}));

test('each company sees itself and its own people, and nothing else', async () => {
  const [a, b] = [await newCompany(), await newCompany()];
  expect(await visible(a.signInId)).toEqual({ companies: [a.id], people: [a.personId] });
  expect(await visible(b.signInId)).toEqual({ companies: [b.id], people: [b.personId] });
});

test('knowing the exact id of another company or person doesn’t help', async () => {
  const [a, b] = [await newCompany(), await newCompany()];
  const rows = await asPerson(a.signInId, async (db) => [
    ...(await db.query('select * from app.company where id = $1', [b.id])).rows,
    ...(await db.query('select * from app.person where id = $1', [b.personId])).rows,
  ]);
  expect(rows).toEqual([]);
});

test.each([
  `update app.company set name = 'Changed'`,
  `delete from app.company`,
  `insert into app.company (name) values ('Extra')`,
  `update app.person set company_id = null, kind = 'admin'`,
  `delete from app.person`,
])('a company person can’t run: %s', async (sql) => {
  const { signInId } = await newCompany();
  await expect(asPerson(signInId, (db) => db.query(sql))).rejects.toThrow(/permission denied/);
});

test('a candidate sees only themselves', async () => {
  await newCompany();
  const signInId = randomUUID();
  const { rows } = await asSystem((db) => db.query(
    `insert into app.person (sign_in_id, kind, name, email)
     values ($1, 'candidate', 'Kit Example', $2) returning id`,
    [signInId, `${signInId}@candidate.example`]));
  expect(await visible(signInId)).toEqual({ companies: [], people: [rows[0].id] });
});

test('someone we don’t know sees nothing, and someone signed out is refused', async () => {
  await newCompany();
  expect(await visible(randomUUID())).toEqual({ companies: [], people: [] });
  expect(() => asPerson('', async () => null)).toThrow('Not signed in');
});

test('companies stay apart when many calls share the same few connections', async () => {
  const [a, b] = [await newCompany(), await newCompany()];
  await Promise.all(Array.from({ length: 200 }, async (_, i) => {
    if (i % 5 === 0) {
      // A call that fails must not leave its access behind on the connection.
      await expect(asPerson(a.signInId, (db) => db.query('delete from app.company'))).rejects.toThrow();
    } else if (i % 5 === 1) {
      const { rows } = await asSystem((db) => db.query(
        `select current_user = session_user as system, auth.uid() as uid`));
      expect(rows).toEqual([{ system: true, uid: null }]);
    } else {
      const mine = i % 2 ? a : b;
      expect(await visible(mine.signInId)).toEqual({ companies: [mine.id], people: [mine.personId] });
    }
  }));
});

test('every table has its access rules switched on', async () => {
  const { rows } = await asSystem((db) => db.query(
    `select relname from pg_class
     where relnamespace = 'app'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`));
  expect(rows).toEqual([]);
});
