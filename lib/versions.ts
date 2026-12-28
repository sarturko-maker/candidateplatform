// Writing a test, and putting it live and retiring it. The admin works on every
// test. A company works on its own, by the database's access rules.
import { asAdmin } from './admin.ts';
import { AiProblem } from './ai.ts';
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import { asPerson } from './db.ts';
import type { Draft } from './draft-shape.ts';
import { trapsOf } from './open-tests.ts';
import type { Person } from './sign-in.ts';
import { lines, missing, readNames, untitled, type Guide, type Kind, type Todo, type Trap, type Version } from './version-rules.ts';

type Db = Parameters<Parameters<typeof asAdmin>[1]>[0];
export type VersionSummary = Pick<Version, 'id' | 'title' | 'state' | 'kind' | 'companyName' | 'candidates'> & { namesLeft: number };

// `tests` is where this person finds the tests they may work on. In the
// database, own_test shows a company its own and nobody else's.
const as = <T>(me: Person, work: (db: Db, tests: string) => Promise<T>): Promise<T> => (me.kind === 'company'
  ? asPerson(me.signInId, (db) => work(db, 'app.own_test')) : asAdmin(me, (db) => work(db, 'app.test_version')));

const companyName = '(select name from app.company where id = v.company_id) as "companyName"';
const summaryColumns = `id, title, state, kind, ${companyName}, cardinality(other_sides_used) as candidates, cardinality(other_sides) as "namesLeft"`;
const inUse = 'exists (select from app.role where test_version_id = v.id)';

export const versions = (me: Person): Promise<VersionSummary[]> => as(me, async (db, tests) =>
  (await db.query(`select ${summaryColumns} from ${tests} v order by state = 'retired', title, created_at`)).rows);

// Everything about one test. For whoever writes it and never for a candidate.
export const version = (me: Person, id: string): Promise<Version | null> => as(me, (db, tests) => read(db, tests, id));

async function read(db: Db, tests: string, id: string): Promise<Version | null> {
  const { rows: [found] } = await db.query(
    `select id, title, state, kind, ${companyName}, about, ${candidateColumns}, model_answer as "modelAnswer", reply_guide as "replyGuide",
            twist_guide as "twistGuide", ai_notes as notes, other_sides as "otherSides", cardinality(other_sides_used) as candidates,
            ${inUse} as "inUse"
     from ${tests} v where id = $1`, [id]);
  return found ? { ...found, traps: await trapsOf(db, id) } : null;
}

export const addVersion = (me: Person, title: string): Promise<string> => as(me, async (db, tests) =>
  (await db.query(`insert into ${tests} (title) values ($1) returning id`, [title])).rows[0].id);

// Only a draft can be changed. Once a test is live, everyone who sits it has to
// get the same one. False if it isn't a draft. The row stays held until the
// change is in, so a test can't go live halfway through one.
const change = (me: Person, id: string, work: (db: Db, tests: string) => Promise<unknown>): Promise<boolean> => as(me, async (db, tests) => {
  const draft = await db.query(`select from ${tests} where id = $1 and state = 'draft' for no key update`, [id]);
  if (!draft.rowCount) return false;
  await work(db, tests);
  return true;
});

export const saveWording = (me: Person, id: string, w: CandidateCopy & { title: string }) => change(me, id, (db, tests) => db.query(
  `update ${tests} set title = $2, acts_for = $3, email = $4, files = $5, contract = $6, twist = $7 where id = $1`,
  [id, w.title, w.actsFor, w.email, JSON.stringify(w.files), JSON.stringify(w.contract), w.twist]));

// Whether it is a template, a demo or for one company, and what companies read
// under its title. For the admin only. Once a test is a company's own it stays
// so, or its words could reach somebody else. False if it can't change.
export const savePurpose = (me: Person, id: string, { kind, companyId, about }: { kind: Kind; companyId?: string; about: string }) =>
  asAdmin(me, async (db) => (await db.query(
    `update app.test_version set kind = $2, company_id = $3, about = $4 where id = $1 and state = 'draft' and company_id is null`,
    [id, kind, companyId, about])).rowCount === 1);

export const saveGuide = (me: Person, id: string, g: Guide) => change(me, id, (db, tests) => db.query(
  `update ${tests} set model_answer = $2, reply_guide = $3, twist_guide = $4 where id = $1`,
  [id, g.modelAnswer, g.replyGuide, g.twistGuide]));

const trapValues = (id: string, t: Omit<Trap, 'id'>) =>
  [id, t.decoy, t.type, t.clauses, t.whatItDoes, t.caught, t.partlyCaught, t.interviewQuestion];
const insertTrap = (db: Db, id: string, t: Omit<Trap, 'id'>) => db.query(
  `insert into app.trap (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
   values ($1, $2, $3, $4, $5, $6, $7, $8)`, trapValues(id, t));

export const saveTrap = (me: Person, id: string, trapId: string | null, t: Omit<Trap, 'id'>) => change(me, id, (db) => trapId
  ? db.query(`update app.trap set decoy = $2, type = $3, clauses = $4, what_it_does = $5, caught = $6,
      partly_caught = $7, interview_question = $8 where test_version_id = $1 and id = $9`, [...trapValues(id, t), trapId])
  : insertTrap(db, id, t));
export const removeTrap = (me: Person, id: string, trapId: string) => change(me, id, (db) =>
  db.query('delete from app.trap where test_version_id = $1 and id = $2', [id, trapId]));

// Puts everything in a draft from the AI into a test, apart from the names.
async function fill(db: Db, tests: string, id: string, d: Draft) {
  await db.query(
    `update ${tests} set title = $2, acts_for = $3, email = $4, files = $5, contract = $6, twist = $7,
            model_answer = $8, reply_guide = $9, twist_guide = $10, ai_notes = $11 where id = $1`,
    [id, d.title || untitled, d.actsFor, d.email, JSON.stringify(d.files), d.contract && JSON.stringify(d.contract), d.twist,
      d.modelAnswer, d.replyGuide, d.twistGuide, d.notes]);
  await db.query('delete from app.trap where test_version_id = $1', [id]);
  for (const trap of d.traps) await insertTrap(db, id, trap);
}

// Starts a new test from a draft. It stays a draft until a person makes it live.
export const addDraft = (me: Person, d: Draft): Promise<string> => as(me, async (db, tests) => {
  const { rows: [{ id }] } = await db.query(`insert into ${tests} (title, other_sides) values ($1, $2) returning id`,
    [d.title || untitled, d.otherSides]);
  await fill(db, tests, id, d);
  return id;
});

const copyTemplate = async (db: Db, template: string): Promise<string | null> =>
  (await db.query('select app.copy_template($1) as id', [template])).rows[0].id;

// The whole of a template, for the AI to change, or null if this company can't use
// it. The guide opens to a company only in a copy of its own. So this makes one,
// reads it and undoes it, and nothing is left behind if the AI then fails.
export const templateToCopy = (me: Person, template: string): Promise<Version | null> => asPerson(me.signInId, async (db) => {
  await db.query('savepoint before');
  const id = await copyTemplate(db, template);
  const found = id && await read(db, 'app.own_test', id);
  await db.query('rollback to savepoint before');
  return found || null;
});

// A draft of the company's own, copied from a template and then changed by the AI.
export const addCopy = (me: Person, template: string, d: Draft): Promise<string | null> => asPerson(me.signInId, async (db) => {
  const id = await copyTemplate(db, template);
  if (!id) return null;
  await fill(db, 'app.own_test', id, d);
  await db.query('update app.own_test set other_sides = $2 where id = $1', [id, d.otherSides]);
  return id;
});

// Saves what the AI made of `before`. False if the test has changed since then, or
// isn't a draft, because an answer takes a while and someone may have been typing.
export const replaceDraft = async (me: Person, id: string, before: Version, d: Draft): Promise<boolean> => {
  let same = false;
  await change(me, id, async (db, tests) => {
    const now = await read(db, tests, id);
    const words = ({ candidates: _, inUse: __, otherSides: ___, ...rest }: Version) => JSON.stringify(rest);
    same = !!now && words(now) === words(before);
    if (same) await fill(db, tests, id, d);
  });
  return same;
};

// The owner's private instructions for the AI, or "" if they haven't been loaded.
// Send them to the AI and never to a page. For a company, the database counts one
// request each time and gives nothing once the day's are used up.
export async function instructions(me: Person): Promise<string> {
  const words: string | null | undefined = me.kind === 'company'
    ? await asPerson(me.signInId, async (db) => (await db.query('select app.ask_ai() as words')).rows[0].words)
    : await asAdmin(me, async (db) => (await db.query(`select words from app.skill where id = 'write-a-test'`)).rows[0]?.words ?? '');
  if (words == null) throw new AiProblem('Your company has used its 30 AI requests for today. You can go on by hand, or ask the AI again tomorrow.');
  return words;
}

// Replaces the names that are still to be used, whatever state the test is in.
// Saves every name that it can. Gives back the ones it left out, and why.
export const saveNames = (me: Person, id: string, typed: string): Promise<string[]> => as(me, async (db, tests) => {
  // Held, so that nobody takes a name between the check and the save.
  const { rows: [found] } = await db.query<{ used: string[] }>(
    `select other_sides_used as used from ${tests} where id = $1 for no key update`, [id]);
  if (!found) return ['There is no such test.'];
  const { names, leftOut } = readNames(lines(typed), found.used);
  // The database leaves out any that a template and its copies would share.
  const { rows: [{ kept }] } = await db.query<{ kept: string[] }>(
    `update ${tests} set other_sides = $2 where id = $1 returning other_sides as kept`, [id, names]);
  return [...leftOut, ...names.filter((name) => !kept.includes(name)).map((name) => `“${name}” is already on another version of this test`)];
});

// Gives back what is still to do. If that is nothing, the test is now live.
export const makeLive = (me: Person, id: string): Promise<Todo[]> => as(me, async (db, tests) => {
  await db.query(`select from ${tests} where id = $1 for no key update`, [id]);
  const found = await read(db, tests, id);
  if (!found) return [{ page: '', box: '', text: 'There is no such test.' }];
  const todo = missing(found);
  if (!todo.length) await db.query(`update ${tests} set state = 'live' where id = $1`, [id]);
  return todo;
});

// No company can choose it from now on. Roles that already use it keep it.
export const retire = (me: Person, id: string) => as(me, (db, tests) =>
  db.query(`update ${tests} set state = 'retired' where id = $1 and state = 'live'`, [id]));

// To put a mistake right before anyone relies on the test. False if a role uses it.
export const backToDraft = (me: Person, id: string) => as(me, async (db, tests) =>
  (await db.query(`update ${tests} v set state = 'draft' where id = $1 and not ${inUse}`, [id])).rowCount === 1);

// What candidate number `which` on the list of names would get. It uses up no
// names, and it never reads the traps or the guide. Null if there is no such test.
export const preview = (me: Person, id: string, which = 1) => as(me, async (db, tests) => {
  const { rows: [found] } = await db.query<CandidateCopy & { name: string | null; names: number; draft: boolean }>(
    `select ${candidateColumns}, state = 'draft' as draft, cardinality(other_sides) as names,
            other_sides[1 + ($2::int - 1) % greatest(cardinality(other_sides), 1)] as name
     from ${tests} where id = $1`, [id, which]);
  return found ? { copy: copyFor(found, found.name ?? 'Made-up Example Limited'), names: found.names, draft: found.draft } : null;
});
