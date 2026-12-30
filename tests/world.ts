// Two made-up companies, each with a team, a role, tests of its own, and one
// candidate at every stage of a test. Both kinds of permission test, database and browser, use it.
import { createHash, randomUUID } from 'node:crypto';
import { asSystem } from '../lib/db.ts';

export const states = ['invited', 'ready', 'running', 'twist', 'done', 'deleted'] as const;
export type State = (typeof states)[number];
export type Someone = { id: string; signInId: string; email: string };
type Db = Parameters<Parameters<typeof asSystem>[0]>[0];

const one = async (db: Db, sql: string, values: unknown[]) => (await db.query(sql, values)).rows[0].id as string;

export async function newPerson(db: Db, kind: string, companyId: string | null = null): Promise<Someone> {
  const signInId = randomUUID();
  const email = `${signInId}@people.example`;
  const id = await one(db, `insert into app.person (sign_in_id, kind, company_id, name, email)
    values ($1, $2, $3, $4, $5) returning id`, [signInId, kind, companyId, `Person ${signInId.slice(0, 8)}`, email]);
  return { id, signInId, email };
}

// A whole test, with words that give away where they came from. No candidate may
// ever be sent one that starts with "hidden-". The ones that start with "secret-"
// are for a candidate, at the right stage. Only an admin sees either before then.
// Words that start with "shown-" are for companies and not for candidates. In a
// demo, which anyone may read, all but the hidden ones start with "open-" instead.
// tests/database/versions.test.ts fails if a part of a test has no such word.
// `of` is the company that a test belongs to, and the template it was copied from.
type Kind = 'template' | 'demo' | 'company';
export async function newVersion(db: Db, state: 'draft' | 'live' | 'retired', kind: Kind = 'template', of: { companyId?: string; template?: string } = {}) {
  const [word, about] = kind === 'demo' ? ['open', 'open-about'] : ['secret', 'shown-about'];
  const id = await one(db, `insert into app.test_version
      (title, state, kind, about, acts_for, email, files, contract, twist, model_answer, reply_guide, twist_guide, ai_notes, other_sides, company_id, copied_from)
    values ($1, $2, $6, $7, $8 || '-client', $8 || '-email from {other side}', $3, $4, $8 || '-twist about {other side}',
      'hidden-model-answer', '{hidden-reply-weak,hidden-reply-good}', '{hidden-twist-weak,hidden-twist-good}', 'hidden-ai-notes', $5, $9, $10) returning id`,
    [`Test ${randomUUID().slice(0, 8)}`, state,
      JSON.stringify(['Client profile', 'Policy', 'Playbook'].map((name, i) => ({ name, text: `${word}-file-${i + 1}` }))),
      JSON.stringify({ title: `${word}-contract`, parties: `Between {other side} and ${word}-client.`, clauses: [
        { heading: 'Services', text: `${word}-clause-1 is done by {other side}.` },
        { heading: 'Term', text: `${word}-clause-2 lasts for one year.` },
      ] }),
      // A copy never shares a name with its template.
      Array.from({ length: 30 }, (_, i) => `Name${i + (of.template ? 101 : 1)}x Example Limited`), kind, about, word, of.companyId, of.template]);
  for (const kind of ['trap', 'decoy']) {
    await db.query(`insert into app.trap
        (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
      values ($1, $2, $3, '1 hidden-clauses', $4, $5, $6, $7)`,
      [id, kind === 'decoy', ...['type', 'what', 'caught', 'partly', 'question'].map((part) => `hidden-${kind}-${part}`)]);
  }
  return id;
}

// Three tests of a company's own: a draft, one it can use, and a copy of a template.
async function newOwnTests(db: Db, companyId: string, template: string) {
  const draftId = await newVersion(db, 'draft', 'company', { companyId });
  const draftTrapId = await one(db, 'select id from app.trap where test_version_id = $1 and not decoy', [draftId]);
  return {
    draftId, draftTrapId, liveId: await newVersion(db, 'live', 'company', { companyId }),
    copyId: await newVersion(db, 'draft', 'company', { companyId, template }),
  };
}

async function newCompany(db: Db, versionState: 'live' | 'retired') {
  const id = await one(db, `insert into app.company (name, billing_contact, approved_at, candidates_allowed)
    values ($1, 'Billing Example', now(), 100) returning id`,
    [`Company ${randomUUID().slice(0, 8)}`]);
  const team = [await newPerson(db, 'company', id), await newPerson(db, 'company', id)];
  const versionId = await newVersion(db, versionState);
  const trapId = await one(db, 'select id from app.trap where test_version_id = $1 and not decoy', [versionId]);
  const jobTitle = `Job ${randomUUID().slice(0, 8)}`;
  const roleId = await one(db, `insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
    values ($1, $2, $3, current_date + 30, current_date + 60) returning id`, [id, jobTitle, versionId]);
  const orderId = await one(db, `insert into app.customer_order (company_id, ordered_on, roles, amount_pence)
    values ($1, current_date, 1, 25000) returning id`, [id]);
  const scoreId = await one(db, `insert into app.ai_score (test_version_id, tool, taken_on)
    values ($1, 'Made-up AI', current_date) returning id`, [versionId]);

  const own = await newOwnTests(db, id, versionId);

  const candidates = {} as Record<State, Someone & { attemptId: string }>;
  const workLog = {} as Record<State, string>;
  for (const [i, state] of states.entries()) {
    const person = await newPerson(db, 'candidate');
    // Everyone past "ready" began five minutes ago, and everyone past "running" has just handed in.
    const [begun, handedIn] = [i > 1, i > 2];
    const attemptId = await one(db, `insert into app.attempt
        (role_id, person_id, test_version_id, number, state, started_at, main_ends_at, twist_ends_at, finished_at)
      values ($1, $2, $3, $4, $5, case when $6 then now() - interval '5 minutes' end, case when $6 then now() + interval '20 minutes' end,
        case when $7 then now() + interval '5 minutes' end, case when $8 then now() end) returning id`,
      [roleId, person.id, versionId, 1001 + i, state, begun, handedIn, i > 3]);
    await db.query(`insert into app.answer (attempt_id, reply) values ($1, 'secret-reply')`, [attemptId]);
    workLog[state] = await one(db, `insert into app.work_log (attempt_id, event, detail)
      values ($1, 'route', '{"route": "by hand"}') returning id`, [attemptId]);
    // What the AI wrote, which is for the company alone.
    await db.query(`insert into app.account (attempt_id, words) values ($1, $2)`, [attemptId, JSON.stringify({
      howTheyWorked: 'hidden-account-worked', whatTheyLookedAt: 'hidden-account-looked', judgementCalls: [{ point: 'hidden-account-call', quote: '' }] })]);
    candidates[state] = { ...person, attemptId };
  }
  return { id, team, versionId, trapId, roleId, jobTitle, orderId, scoreId, own, candidates, workLog };
}

// Two tests that no company has chosen.
async function newSpares(db: Db) {
  const draftId = await newVersion(db, 'draft');
  const draftTrapId = await one(db, 'select id from app.trap where test_version_id = $1 and not decoy', [draftId]);
  return { draftId, draftTrapId, spareId: await newVersion(db, 'retired') };
}

// A company that has just created its own account, so the admin hasn't approved it.
async function newArrival(db: Db) {
  const name = `Company ${randomUUID().slice(0, 8)}`;
  const id = await one(db, 'insert into app.company (name) values ($1) returning id', [name]);
  return { id, name, team: [await newPerson(db, 'company', id)] };
}

export type Company = Awaited<ReturnType<typeof newCompany>>;

export const newWorld = () => asSystem(async (db) => ({
  a: await newCompany(db, 'live'),
  b: await newCompany(db, 'retired'),
  admin: await newPerson(db, 'admin'),
  ...(await newSpares(db)),
  fresh: await newArrival(db),
  demoId: await newVersion(db, 'live', 'demo'),
  stranger: { id: '', signInId: randomUUID(), email: 'nobody@people.example' }, // Has no account.
}));

// Signs someone in without going through the email, and gives back their cookie.
export async function sessionFor(person: Someone) {
  const token = randomUUID();
  await asSystem((db) => db.query('insert into local.session (token_hash, sign_in_id) values ($1, $2)',
    [createHash('sha256').update(token).digest('hex'), person.signInId]));
  return { name: 'session', value: token };
}

// Every row of every table, as text, to search for something that shouldn't be there.
export const everythingKept = () => asSystem(async (db) => {
  const { rows: tables } = await db.query(
    `select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('app', 'local') order by 1`);
  const kept: string[] = [];
  for (const { name } of tables) kept.push(...(await db.query(`select to_jsonb(t)::text as row from ${name} t`)).rows.map(({ row }) => row));
  return kept.join('\n');
});
