// What a company's people do: their team and their roles. Everything here runs
// with the database's access rules, so one company can't reach another's.
import { asPerson } from './db.ts';
import type { LineKey } from './how-they-worked.ts';
import type { Person } from './sign-in.ts';

export type Teammate = { id: string; name: string; email: string };
export type Role = {
  id: string; jobTitle: string; test: string; testId: string; ownTest: boolean; closesOn: string; deleteOn: string;
  closed: boolean; // The last day has passed.
  waiting: number; // Candidates who asked for something and have no answer yet.
  answers: number; // Candidates who have handed in.
  matters: LineKey[]; // The lines about how someone worked that come first on each result.
};

// `left` is how many more candidates the company may invite in its trial.
export type Standing = { approved: boolean; allowed: number; left: number };
export const standing = (me: Person): Promise<Standing> => asPerson(me.signInId, async (db) =>
  (await db.query(
    `select approved_at is not null as approved, candidates_allowed as allowed,
            greatest(candidates_allowed - candidates_invited, 0) as left
     from app.company where id = $1`, [me.companyId])).rows[0]);

export const team = (me: Person): Promise<Teammate[]> => asPerson(me.signInId, async (db) =>
  (await db.query(
    'select id, name, email from app.person where company_id = $1 order by name, email', [me.companyId])).rows);

// False if the address can't be used, because somebody already signs in with it.
export async function addTeammate(me: Person, { name, email }: { name: string; email: string }) {
  try {
    await asPerson(me.signInId, (db) => db.query(
      `insert into app.person (kind, company_id, name, email) values ('company', $1, $2, $3)`,
      [me.companyId, name, email]));
    return true;
  } catch (e) {
    if ((e as { code?: string }).code === '23505') return false;
    throw e;
  }
}

// They are signed out at once. Nobody can remove themselves.
export const removeTeammate = (me: Person, id: string) => asPerson(me.signInId, async (db) =>
  (await db.query('delete from app.person where id = $1', [id])).rowCount === 1);

const open = `r.closes_on >= (now() at time zone 'Europe/London')::date`; // Until midnight on the last day.
const roleColumns = `r.id, r.job_title as "jobTitle", v.title as test, v.id as "testId", v.kind = 'company' as "ownTest",
  r.closes_on::text as "closesOn", r.delete_on::text as "deleteOn",
  (select count(*)::int from app.attempt where role_id = r.id and state = 'invited' and needs <> '' and ${open}) as waiting,
  (select count(*)::int from app.attempt where role_id = r.id and state = 'done') as answers, r.matters, not ${open} as closed
  from app.role r join app.test_version v on v.id = r.test_version_id`;

// An answer whose page was closed is in once its time is up, so each of these looks first.
export const roles = (me: Person): Promise<Role[]> => asPerson(me.signInId, async (db) => {
  await db.query('select app.settle_answers()');
  return (await db.query(`select ${roleColumns} order by r.closes_on desc, r.created_at desc`)).rows;
});

export const role = (me: Person, id: string): Promise<Role | undefined> => asPerson(me.signInId, async (db) => {
  await db.query('select app.settle_answers()');
  return (await db.query(`select ${roleColumns} where r.id = $1`, [id])).rows[0];
});

// The company's own tests, and the templates once the admin has approved the company.
export const testsToChoose = (me: Person): Promise<{ id: string; title: string; about: string; kind: 'company' | 'template' }[]> =>
  asPerson(me.signInId, async (db) =>
    (await db.query(`select id, title, about, kind from app.test_version where state = 'live' and kind <> 'demo' order by kind, title`)).rows);

type NewRole = { jobTitle: string; testId: string; closesOn: string; deleteOn: string; matters?: LineKey[] };

// `closesOn` is the last day to take the test. With no deletion date, results are
// kept for 12 months after it.
export const addRole = (me: Person, { jobTitle, testId, closesOn, deleteOn, matters = [] }: NewRole) =>
  asPerson(me.signInId, async (db): Promise<{ id: string } | { problem: string }> => {
    const { rows: [day] } = await db.query(
      `select $1::date >= (now() at time zone 'Europe/London')::date as "closesLater",
              ($1::date + interval '12 months')::date::text as latest`, [closesOn]);
    if (!day.closesLater) return { problem: 'The last day to take the test has already passed.' };
    const last = deleteOn || day.latest;
    if (last <= closesOn) return { problem: 'Results have to be deleted after the last day to take the test, not before.' };
    if (last > day.latest) return { problem: 'Results can be kept for up to 12 months after the last day to take the test.' };
    const live = await db.query(`select from app.test_version where id = $1 and state = 'live' and kind <> 'demo'`, [testId]);
    if (!live.rowCount) return { problem: 'That test is no longer available. Choose another.' };
    const { rows: [added] } = await db.query(
      `insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on, matters)
       values ($1, $2, $3, $4, $5, $6) returning id`, [me.companyId, jobTitle, testId, closesOn, last, matters]);
    return added;
  });

// Candidates who asked for extra time or another format when they accepted the rules.
export type Request = { id: string; name: string; email: string; needs: string; answered: boolean; extraTime: number };
export const requests = (me: Person, roleId: string): Promise<Request[]> => asPerson(me.signInId, async (db) =>
  (await db.query(
    `select a.id, p.name, p.email, a.needs, a.state <> 'invited' as answered, a.extra_time_percent as "extraTime"
     from app.attempt a join app.person p on p.id = a.person_id where a.role_id = $1 and a.needs <> '' order by answered, p.name`, [roleId])).rows);

// The candidates who have handed in, by name.
export const answers = (me: Person, roleId: string): Promise<{ id: string; name: string; email: string }[]> => asPerson(me.signInId, async (db) =>
  (await db.query(
    `select a.id, p.name, p.email from app.attempt a join app.person p on p.id = a.person_id
     where a.role_id = $1 and a.state = 'done' order by p.name, p.email`, [roleId])).rows);

export const extraTimes = [0, 25, 50, 100]; // Per cent.
// Opens the test to the candidate. False if it has been answered already, or isn't this company's.
export const answerRequest = (me: Person, attemptId: string, extraTime: number): Promise<boolean> => asPerson(me.signInId, async (db) =>
  (await db.query('select app.answer_request($1, $2) as yes', [attemptId, extraTime])).rows[0].yes);
