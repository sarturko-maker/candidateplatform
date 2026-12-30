// The clock, one second either side of each deadline. Nothing here waits. Inside one
// transaction the database's clock stands still, so each test sets the deadline
// around it and then acts as the candidate.
import { randomUUID } from 'node:crypto';
import { beforeAll, expect, test } from 'vitest';
import { asSystem } from '@/lib/db';
import { newPerson, newWorld, type Company, type Someone } from '../world';

type Db = Parameters<Parameters<typeof asSystem>[0]>[0];
type World = Awaited<ReturnType<typeof newWorld>>;
let world: World;
beforeAll(async () => { world = await newWorld(); });

// A new candidate for company a's test, who has chosen how to work.
async function invite(db: Db, { state = 'ready', extra = 0, company = world.a as Company, needs = '' } = {}) {
  const person = await newPerson(db, 'candidate');
  await db.query('update app.test_version set other_sides = array[$2] where id = $1', [company.versionId, `Name ${person.id}`]); // Never runs out.
  const { rows: [{ id }] } = await db.query(`insert into app.attempt (role_id, person_id, test_version_id, number, state, extra_time_percent, needs)
    values ($1, $2, $3, (select max(number) + 1 from app.attempt where role_id = $1), $4, $5, $6) returning id`,
    [company.roleId, person.id, company.versionId, state, extra, needs]);
  await db.query(`insert into app.work_log (attempt_id, event, detail) values ($1, 'route', '{"route": "by hand"}')`, [id]);
  return { ...person, attemptId: id as string };
}
type Candidate = Awaited<ReturnType<typeof invite>>;

// Runs as the person, with the access rules on, in a transaction that is already open.
async function as<T>(db: Db, person: Someone, work: () => Promise<T>): Promise<T> {
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: person.signInId })]);
  await db.query('set local role authenticated');
  const result = await work();
  await db.query('reset role');
  return result;
}
const call = (db: Db, who: Candidate, name: string, ...values: unknown[]) => as(db, who, async () =>
  (await db.query(`select * from app.${name}($1${values.map((_, i) => `, $${i + 2}`).join('')})`, [who.attemptId, ...values])).rows[0]);
const begin = async (db: Db, who: Candidate) => (await call(db, who, 'begin_test')).begin_test;
const open = (db: Db, who: Candidate) => call(db, who, 'open_attempt');
let turn = 0;
const page = randomUUID();
type Work = { reply?: string; parts?: string[]; handingIn?: boolean; page?: string; base?: number; turn?: number };
const save = async (db: Db, who: Candidate, { reply = 'words', parts = [], handingIn = false, page: from = page, base = 0, turn: n = ++turn }: Work = {}) =>
  (await call(db, who, 'save_work', from, base, n, reply, 'a.docx', '[]', '[]', 0, 0, parts, '[]', handingIn)).result;
const saveTwist = async (db: Db, who: Candidate, words: string, sending = false) =>
  (await call(db, who, 'save_twist', page, 1, ++turn, words, sending)).result;
const kept = async (db: Db, who: Candidate) => (await db.query(
  `select a.*, s.reply, s.twist, extract(epoch from main_ends_at - started_at) as main, extract(epoch from twist_ends_at - main_ends_at) as "twistAfterMain",
     extract(epoch from now() - started_at) as ago, finished_at = twist_ends_at as "finishedOnTime"
   from app.attempt a left join app.answer s on s.attempt_id = a.id where a.id = $1`, [who.attemptId])).rows[0];
// Moves the main deadline to this many seconds from now. Less than 0 is in the past.
const endsIn = (db: Db, who: Candidate, seconds: number, which = 'main_ends_at') =>
  db.query(`update app.attempt set ${which} = now() + $2 * interval '1 second' where id = $1`, [who.attemptId, seconds]);
const begun = async (db: Db, extra = 0) => { const who = await invite(db, { extra }); await begin(db, who); return who; };

test('Begin starts 25 minutes, and extra time lengthens one candidate’s clock and nobody else’s', () => asSystem(async (db) => {
  const [plain, more] = [await begun(db), await begun(db, 20)];
  expect(await kept(db, plain)).toMatchObject({ state: 'running', main: '1500.000000', ago: '0.000000' });
  expect(Number((await kept(db, more)).main)).toBe(1800);
  expect(await open(db, plain)).toMatchObject({ ms_left: 1_500_000, main_minutes: 25, twist_minutes: 5 });
  expect(await open(db, more)).toMatchObject({ ms_left: 1_800_000, main_minutes: 30, twist_minutes: 6 });
  await save(db, more, { handingIn: true });
  expect((await open(db, more)).ms_left).toBe(360_000);
}));

test('Begin pressed twice, or in two windows at once, starts the clock once', async () => {
  const who = await asSystem((db) => invite(db));
  expect(await Promise.all([1, 2, 3].map(() => asSystem((db) => begin(db, who))))).toEqual([true, true, true]);
  await asSystem(async (db) => {
    await db.query(`update app.attempt set started_at = started_at - interval '10 minutes', main_ends_at = main_ends_at - interval '10 minutes' where id = $1`, [who.attemptId]);
    const before = await kept(db, who);
    expect(await begin(db, who)).toBe(true);
    expect(await kept(db, who)).toEqual(before);
    await endsIn(db, who, -6);
    expect(await begin(db, who)).toBe(false); // The time is up, and pressing again doesn't bring it back.
    expect((await kept(db, who)).state).toBe('twist');
  });
});

test('nobody can begin before the rules are accepted, extra time is answered and a way of working is chosen', () => asSystem(async (db) => {
  for (const state of ['invited', 'done', 'marked']) expect(await begin(db, await invite(db, { state })), state).toBe(false);
  expect(await begin(db, await invite(db, { state: 'invited', needs: 'More time' }))).toBe(false);
  const who = await invite(db);
  await db.query('delete from app.work_log where attempt_id = $1', [who.attemptId]);
  expect(await begin(db, who)).toBe(false);
  expect((await call(db, who, 'choose_route', 'by magic')).choose_route).toBe(false);
  expect((await call(db, who, 'choose_route', 'by hand')).choose_route).toBe(true);
  expect(await begin(db, who)).toBe(true);
}));

test('the test can be begun until the end of the last day, and carries on after it', () => asSystem(async (db) => {
  const today = `(now() at time zone 'Europe/London')::date`;
  const lastDay = (days: number) => db.query(`update app.role set closes_on = ${today} + $2::int, delete_on = ${today} + 60 where id = $1`, [world.a.roleId, days]);
  const [late, early] = [await invite(db), await invite(db)];
  await lastDay(0);
  expect(await begin(db, early)).toBe(true);
  await lastDay(-1);
  expect(await begin(db, late)).toBe(false);
  expect(await open(db, late)).toMatchObject({ closed: true, acts_for: '' });
  expect((await call(db, await invite(db, { state: 'invited' }), 'accept_rules', '')).accept_rules).toBe(false);
  expect(await save(db, early)).toBe('saved');
  // Nor can a company answer a request then, because the test wouldn't open.
  const asked = await invite(db, { state: 'invited', needs: 'More time' });
  const answer = () => as(db, world.a.team[0], async () => (await db.query('select app.answer_request($1, 25) as yes', [asked.attemptId])).rows[0].yes);
  expect(await answer()).toBe(false);
  await lastDay(0);
  expect(await answer()).toBe(true);
  await lastDay(30);
}));

test.each([[1, 'running', 'saved'], [0, 'running', 'saved'], [-1, 'running', 'saved'], [-4, 'running', 'saved'], [-5, 'running', 'saved'], [-6, 'twist', 'late']])(
  'with the main deadline %i seconds away, the test is "%s" and a save is "%s"', (seconds, state, result) => asSystem(async (db) => {
    const who = await begun(db);
    expect(await save(db, who, { reply: 'in time' })).toBe('saved');
    await endsIn(db, who, seconds);
    const now = await open(db, who);
    expect(now).toMatchObject({ state, twist: state === 'twist' ? expect.stringContaining('secret-twist') : '' });
    if (state === 'running') expect(now.ms_left).toBe(Math.max(0, seconds) * 1000);
    expect(await save(db, who, { reply: 'the last words' })).toBe(result);
    expect((await kept(db, who)).reply).toBe(result === 'saved' ? 'the last words' : 'in time');
  }));

test.each([[1, 'twist', 'saved'], [-1, 'twist', 'saved'], [-5, 'twist', 'saved'], [-6, 'done', 'late']])(
  'with the twist’s deadline %i seconds away, the test is "%s" and a save is "%s"', (seconds, state, result) => asSystem(async (db) => {
    const who = await begun(db);
    await save(db, who, { handingIn: true });
    expect(await saveTwist(db, who, 'in time')).toBe('saved');
    await endsIn(db, who, seconds, 'twist_ends_at');
    expect((await open(db, who)).state).toBe(state);
    expect(await saveTwist(db, who, 'the last words')).toBe(result);
    expect((await kept(db, who)).twist).toBe(result === 'saved' ? 'the last words' : 'in time');
  }));

test('the twist counts from the hand-in, or from the deadline if that came first', () => asSystem(async (db) => {
  for (const [seconds, left] of [[600, 300], [1, 300], [0, 300], [-3, 297]]) {
    const who = await begun(db);
    await endsIn(db, who, seconds);
    expect(await save(db, who, { handingIn: true })).toBe('saved');
    expect(await open(db, who)).toMatchObject({ state: 'twist', ms_left: left * 1000 });
  }
}));

test('with the page closed, the last save becomes the answer and the clock runs on', () => asSystem(async (db) => {
  const who = await begun(db);
  await save(db, who, { reply: 'my last save' });
  await endsIn(db, who, -120);
  expect(await open(db, who)).toMatchObject({ state: 'twist', reply: 'my last save', ms_left: 180_000 });
  const gone = await begun(db);
  await save(db, gone, { reply: 'never came back' });
  await endsIn(db, gone, -306);
  expect(await open(db, gone)).toMatchObject({ state: 'done', email: '', contract: null, twist: '', reply: '' });
  expect(await kept(db, gone)).toMatchObject({ state: 'done', reply: 'never came back', twistAfterMain: '300.000000', finishedOnTime: true });
  const { rows } = await db.query(`select event, detail, extract(epoch from now() - at)::int as ago from app.work_log where attempt_id = $1 and event = 'hand-in'`, [gone.attemptId]);
  expect(rows).toEqual([{ event: 'hand-in', detail: { pressed: false }, ago: 306 }]); // Dated by the deadline, not by when anyone looked.
}));

test('after hand-in every save is refused, and handing in again changes nothing', () => asSystem(async (db) => {
  const who = await begun(db);
  expect(await save(db, who, { reply: 'final', handingIn: true })).toBe('saved');
  const before = await kept(db, who);
  for (const handingIn of [false, true]) expect(await save(db, who, { reply: 'too late', handingIn })).toBe('late');
  expect(await kept(db, who)).toEqual(before);
  expect(await saveTwist(db, who, 'my answer', true)).toBe('saved');
  expect(await saveTwist(db, who, 'too late')).toBe('late');
  expect(await kept(db, who)).toMatchObject({ state: 'done', reply: 'final', twist: 'my answer' });
}));

test('an older save, or one from another window, never replaces newer work', () => asSystem(async (db) => {
  const who = await begun(db);
  const [first, second] = [randomUUID(), randomUUID()];
  expect(await save(db, who, { page: first, turn: 1, reply: 'one' })).toBe('saved');
  expect(await save(db, who, { page: first, turn: 3, reply: 'three' })).toBe('saved');
  expect(await save(db, who, { page: first, turn: 2, reply: 'two' })).toBe('old'); // It was held up on the way.
  expect(await save(db, who, { page: second, base: 0, turn: 1, reply: 'opened too early' })).toBe('elsewhere');
  expect((await open(db, who)).saves).toBe(2);
  expect(await save(db, who, { page: second, base: 2, turn: 1, reply: 'four' })).toBe('saved');
  expect(await save(db, who, { page: first, turn: 4, reply: 'the first window' })).toBe('elsewhere');
  expect(await save(db, who, { page: first, turn: 5, handingIn: true })).toBe('elsewhere');
  expect(await kept(db, who)).toMatchObject({ reply: 'four', state: 'running' });
}));

test('the work log keeps the first change, the first in each clause, and the hand-in', () => asSystem(async (db) => {
  const who = await begun(db);
  for (const parts of [[], ['7'], ['3', '7'], ['3', '7', '11']]) await save(db, who, { parts });
  await save(db, who, { parts: ['7'], handingIn: true });
  const { rows } = await db.query('select event, detail from app.work_log where attempt_id = $1 order by id', [who.attemptId]);
  expect(rows).toEqual([
    { event: 'route', detail: { route: 'by hand' } }, { event: 'first change', detail: {} },
    ...['7', '3', '11'].map((clause) => ({ event: 'clause', detail: { clause } })), { event: 'hand-in', detail: { pressed: true } },
  ]);
}));

test('the rules are accepted once, and a request waits for that company’s answer', () => asSystem(async (db) => {
  const accept = async (who: Candidate, needs: string) => (await call(db, who, 'accept_rules', needs)).accept_rules;
  const plain = await invite(db, { state: 'invited' });
  expect(await accept(plain, '')).toBe(true);
  expect(await accept(plain, 'Second thoughts')).toBe(false);
  expect(await kept(db, plain)).toMatchObject({ state: 'ready', needs: '' });

  const who = await invite(db, { state: 'invited' });
  expect(await accept(who, 'A quarter more time')).toBe(true);
  expect(await open(db, who)).toMatchObject({ state: 'invited', waiting: true, acts_for: '' });
  expect(await begin(db, who)).toBe(false);
  const answer = (by: Someone, extra: number) => as(db, by, async () =>
    (await db.query('select app.answer_request($1, $2) as yes', [who.attemptId, extra])).rows[0].yes);
  for (const other of [world.b.team[0], world.fresh.team[0], who, world.admin, world.stranger]) expect(await answer(other, 25)).toBe(false);
  for (const extra of [-1, 101]) expect(await answer(world.a.team[0], extra)).toBe(false);
  expect(await answer(world.a.team[0], 25)).toBe(true);
  expect(await answer(world.a.team[0], 50)).toBe(false); // Once only.
  expect(await kept(db, who)).toMatchObject({ state: 'ready', extra_time_percent: 25 });
}));

test('nobody can reach another candidate’s test, even with its exact id', () => asSystem(async (db) => {
  const who = await begun(db);
  for (const other of [world.a.candidates.running, world.a.team[0], world.admin, world.stranger]) {
    const them = { ...other, attemptId: who.attemptId };
    expect(await open(db, them)).toBeUndefined();
    expect(await begin(db, them)).toBe(false);
    expect(await save(db, them, { reply: 'not mine', handingIn: true })).toBe('late');
    expect(await saveTwist(db, them, 'not mine')).toBe('late');
    expect((await call(db, them, 'accept_rules', '')).accept_rules).toBe(false);
    expect((await call(db, them, 'choose_route', 'by hand')).choose_route).toBe(false);
  }
  expect(await kept(db, who)).toMatchObject({ state: 'running', reply: '' });
}));

test.each([['invited', []], ['ready', ['client']], ['running', ['client', 'clause', 'contract', 'email', 'file', 'reply']],
  ['twist', ['client', 'clause', 'contract', 'email', 'file', 'reply', 'twist']], ['done', []], ['marked', []], ['deleted', []]] as const)(
  'a candidate at "%s" is given only what that stage allows', (state, parts) => asSystem(async (db) => {
    const given = JSON.stringify(await open(db, world.a.candidates[state]) ?? {});
    expect([...new Set([...given.matchAll(/(?:hidden|secret|shown)-([a-z]+)/g)].map(([, part]) => part))].sort()).toEqual([...parts].sort());
    expect(given).not.toContain('hidden-');
  }));

test('a candidate’s home page lists their own tests, with the stage by the clock', () => asSystem(async (db) => {
  const who = await begun(db, 100);
  const list = () => as(db, who, async () => (await db.query('select * from app.my_tests()')).rows);
  expect(await list()).toMatchObject([{ id: who.attemptId, job_title: world.a.jobTitle, state: 'running', minutes: 60, closed: false, waiting: false }]);
  await endsIn(db, who, -3600);
  expect(await list()).toMatchObject([{ state: 'done' }]);
  expect(await as(db, world.a.candidates.deleted, async () => (await db.query('select * from app.my_tests()')).rows)).toEqual([]);
}));
