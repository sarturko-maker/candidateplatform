import { expect, test } from 'vitest';
import { addRole, addTeammate, role } from '@/lib/company';
import { asSystem } from '@/lib/db';
import type { Person } from '@/lib/sign-in';
import { newWorld } from '../world';

async function newMe() {
  const { a } = await newWorld();
  const me: Person = { ...a.team[0], kind: 'company', name: 'Sam', companyId: a.id, companyName: 'A' };
  const { rows: [day] } = await asSystem((db) => db.query(
    `select t::text as today, (t - 1)::text as yesterday, (t + interval '12 months')::date::text as latest,
            ((t + interval '12 months')::date + 1)::text as "tooLate"
     from (select (now() at time zone 'Europe/London')::date as t) d`));
  return { me, a, day, add: (closesOn: string, deleteOn = '') => addRole(me, { jobTitle: 'Job', testId: a.versionId, closesOn, deleteOn }) };
}

test('a role may close today or later, and its results go within 12 months', async () => {
  const { me, day, add } = await newMe();
  expect(await add(day.yesterday)).toHaveProperty('problem');
  expect(await add(day.today, day.today)).toHaveProperty('problem');
  expect(await add(day.today, day.tooLate)).toHaveProperty('problem');
  const added = await add(day.today) as { id: string };
  expect(await role(me, added.id)).toMatchObject({ closesOn: day.today, deleteOn: day.latest });
  expect(await add(day.today, day.latest)).toHaveProperty('id');
});

test('an address that is already used can’t be added to a team', async () => {
  const { me, a } = await newMe();
  expect(await addTeammate(me, { name: 'Jo', email: a.candidates.done.email.toUpperCase() })).toBe(false);
});
