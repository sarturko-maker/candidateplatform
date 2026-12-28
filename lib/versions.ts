// The admin's tools for writing a test, and for putting it live and retiring it.
import { asAdmin } from './admin.ts';
import { candidateColumns, copyFor, type CandidateCopy } from './candidate-copy.ts';
import type { Person } from './sign-in.ts';
import { lines, missing, type Guide, type Trap, type Version } from './version-rules.ts';

type Db = Parameters<Parameters<typeof asAdmin>[1]>[0];
export type VersionSummary = Pick<Version, 'id' | 'title' | 'state' | 'candidates'> & { namesLeft: number };

const summaryColumns = `id, title, state, cardinality(other_sides_used) as candidates, cardinality(other_sides) as "namesLeft"`;
const inUse = 'exists (select from app.role where test_version_id = v.id)';

export const versions = (me: Person): Promise<VersionSummary[]> => asAdmin(me, async (db) =>
  (await db.query(`select ${summaryColumns} from app.test_version order by state = 'retired', title, created_at`)).rows);

// Everything about one test. For the admin's own pages and never for a candidate's.
export const version = (me: Person, id: string): Promise<Version | null> => asAdmin(me, (db) => read(db, id));

async function read(db: Db, id: string): Promise<Version | null> {
  const { rows: [found] } = await db.query(
    `select id, title, state, ${candidateColumns}, model_answer as "modelAnswer", reply_guide as "replyGuide",
            twist_guide as "twistGuide", other_sides as "otherSides", cardinality(other_sides_used) as candidates,
            ${inUse} as "inUse"
     from app.test_version v where id = $1`, [id]);
  if (!found) return null;
  const { rows: traps } = await db.query<Trap>(
    `select id, decoy, type, clauses, what_it_does as "whatItDoes", caught, partly_caught as "partlyCaught",
            interview_question as "interviewQuestion"
     from app.trap where test_version_id = $1
     order by decoy, substring(clauses from '\\d{1,4}')::int nulls last, clauses, id`, [id]);
  return { ...found, traps };
}

export const addVersion = (me: Person, title: string): Promise<string> => asAdmin(me, async (db) =>
  (await db.query('insert into app.test_version (title) values ($1) returning id', [title])).rows[0].id);

// Only a draft can be changed. Once a test is live, everyone who sits it has to
// get the same one. False if it isn't a draft. The row stays held until the
// change is in, so a test can't go live halfway through one.
const change = (me: Person, id: string, work: (db: Db) => Promise<unknown>): Promise<boolean> => asAdmin(me, async (db) => {
  const draft = await db.query(`select from app.test_version where id = $1 and state = 'draft' for no key update`, [id]);
  if (!draft.rowCount) return false;
  await work(db);
  return true;
});

export const saveWording = (me: Person, id: string, w: CandidateCopy & { title: string }) => change(me, id, (db) => db.query(
  `update app.test_version set title = $2, acts_for = $3, email = $4, files = $5, contract = $6, twist = $7 where id = $1`,
  [id, w.title, w.actsFor, w.email, JSON.stringify(w.files), JSON.stringify(w.contract), w.twist]));

export const saveGuide = (me: Person, id: string, g: Guide) => change(me, id, (db) => db.query(
  'update app.test_version set model_answer = $2, reply_guide = $3, twist_guide = $4 where id = $1',
  [id, g.modelAnswer, g.replyGuide, g.twistGuide]));

export const saveTrap = (me: Person, id: string, trapId: string | null, t: Omit<Trap, 'id'>) => change(me, id, (db) => {
  const values = [id, t.decoy, t.type, t.clauses, t.whatItDoes, t.caught, t.partlyCaught, t.interviewQuestion];
  return trapId
    ? db.query(`update app.trap set decoy = $2, type = $3, clauses = $4, what_it_does = $5, caught = $6,
        partly_caught = $7, interview_question = $8 where test_version_id = $1 and id = $9`, [...values, trapId])
    : db.query(`insert into app.trap (test_version_id, decoy, type, clauses, what_it_does, caught, partly_caught, interview_question)
        values ($1, $2, $3, $4, $5, $6, $7, $8)`, values);
});
export const removeTrap = (me: Person, id: string, trapId: string) => change(me, id, (db) =>
  db.query('delete from app.trap where test_version_id = $1 and id = $2', [id, trapId]));

// Replaces the names that are still to be used, whatever state the test is in.
export const saveNames = (me: Person, id: string, typed: string) => asAdmin(me, async (db): Promise<{ problem: string } | null> => {
  const names = lines(typed);
  const long = names.find((name) => name.length > 100);
  if (long) return { problem: `Keep each name to 100 characters. This one is too long: ${long.slice(0, 40)}…` };
  const bracket = names.find((name) => /[{}]/.test(name));
  if (bracket) return { problem: `A name can’t have curly brackets in it: ${bracket}` };
  const plain = names.map((name) => name.toLowerCase().replace(/\s+/g, ' '));
  const twice = plain.findIndex((name, i) => plain.indexOf(name) !== i);
  if (twice >= 0) return { problem: `This name is on the list twice: ${names[twice]}` };
  // Held, so that nobody takes a name between the check and the save.
  const { rows: [found] } = await db.query<{ used: string[] }>(
    'select other_sides_used as used from app.test_version where id = $1 for no key update', [id]);
  if (!found) return { problem: 'There is no such test.' };
  const used = found.used.map((name) => name.toLowerCase().replace(/\s+/g, ' '));
  const again = plain.findIndex((name) => used.includes(name));
  if (again >= 0) return { problem: `This name has already been used: ${names[again]}` };
  await db.query('update app.test_version set other_sides = $2 where id = $1', [id, names]);
  return null;
});

// Gives back what is still to do. If that is nothing, the test is now live.
export const makeLive = (me: Person, id: string): Promise<string[]> => asAdmin(me, async (db) => {
  await db.query('select from app.test_version where id = $1 for no key update', [id]);
  const found = await read(db, id);
  if (!found) return ['There is no such test.'];
  const todo = missing(found);
  if (!todo.length) await db.query(`update app.test_version set state = 'live' where id = $1`, [id]);
  return todo;
});

// No company can choose it from now on. Roles that already use it keep it.
export const retire = (me: Person, id: string) => asAdmin(me, (db) =>
  db.query(`update app.test_version set state = 'retired' where id = $1 and state = 'live'`, [id]));

// To put a mistake right before anyone relies on the test. False if a role uses it.
export const backToDraft = (me: Person, id: string) => asAdmin(me, async (db) =>
  (await db.query(`update app.test_version v set state = 'draft' where id = $1 and not ${inUse}`, [id])).rowCount === 1);

// What candidate number `which` on the list of names would get. It uses up no
// names, and it never reads the traps or the guide. Null if there is no such test.
export const preview = (me: Person, id: string, which = 1) => asAdmin(me, async (db) => {
  const { rows: [found] } = await db.query<CandidateCopy & { name: string | null; names: number }>(
    `select ${candidateColumns}, cardinality(other_sides) as names,
            other_sides[1 + ($2::int - 1) % greatest(cardinality(other_sides), 1)] as name
     from app.test_version where id = $1`, [id, which]);
  return found ? { copy: copyFor(found, found.name ?? 'Made-up Example Limited'), names: found.names } : null;
});
