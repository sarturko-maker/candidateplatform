// Companies writing their own tests. Above all, one company against another's.
import { beforeAll, expect, test } from 'vitest';
import { addRole, testsToChoose } from '@/lib/company';
import { asPerson, asSystem } from '@/lib/db';
import { preparedDraft, preparedPlan } from '@/lib/prepared-answers';
import type { Person } from '@/lib/sign-in';
import {
  addCopy, addDraft, addVersion, backToDraft, instructions, makeLive, preview, removeTrap, replaceDraft, retire, saveGuide, saveNames,
  savePurpose, saveTrap, saveWording, templateToCopy, version, versions,
} from '@/lib/versions';
import { newVersion, newWorld, type Someone } from '../world';

type World = Awaited<ReturnType<typeof newWorld>>;
type Side = { id: string; team: Someone[] };
let world: World;
let admin: Person;
beforeAll(async () => {
  world = await newWorld();
  admin = { ...world.admin, kind: 'admin', name: 'Alex', companyId: null, companyName: null };
  await asSystem((db) => db.query(`insert into app.skill (id, words) values ('write-a-test', 'hidden-skill')
    on conflict (id) do update set words = excluded.words`));
});
const of = ({ id, team }: Side): Person => ({ ...team[0], kind: 'company', name: 'Sam', companyId: id, companyName: 'Sam’s' });
const whole = preparedDraft(preparedPlan({ description: 'Coffee machines', documents: [] }));
const wording = { title: 'New title', actsFor: '', email: '', files: [], contract: null, twist: '' };
const guide = { modelAnswer: 'New answer', replyGuide: [], twistGuide: [] };
const trap = { decoy: false, type: '', clauses: '', whatItDoes: 'New', caught: '', partlyCaught: '', interviewQuestion: '' };
const everything = (id: string) => asSystem(async (db) => (await db.query(
  `select to_jsonb(v) as test, (select jsonb_agg(t order by t.id) from app.trap t where t.test_version_id = v.id) as traps
   from app.test_version v where id = $1`, [id])).rows[0]);

test('no tool for tests lets one company read, change or use another’s, or anything of the admin’s', async () => {
  const other = world.b;
  const targets = { ...other.own, template: world.a.versionId, used: other.versionId, adminDraft: world.draftId, demo: world.demoId };
  const trapIn: Record<string, string> = { draftId: other.own.draftTrapId, adminDraft: world.draftTrapId, template: world.a.trapId };
  for (const me of [of(world.a), of(world.fresh)]) {
    const listed = (await versions(me)).map((v) => v.id);
    for (const [name, id] of Object.entries(targets)) {
      if (name === 'draftTrapId') continue;
      const trapId = trapIn[name] ?? crypto.randomUUID();
      const before = await everything(id);
      const seen = (await version(admin, id))!;
      expect(listed, name).not.toContain(id);
      expect(await version(me, id), name).toBeNull();
      expect(await preview(me, id), name).toBeNull();
      for (const change of [
        () => saveWording(me, id, wording), () => saveGuide(me, id, guide), () => saveTrap(me, id, null, trap), () => saveTrap(me, id, trapId, trap),
        () => removeTrap(me, id, trapId), () => replaceDraft(me, id, seen, { ...seen, twist: 'New' }), () => backToDraft(me, id),
      ]) expect(await change(), `${name}: ${change}`).toBe(false);
      expect(await saveNames(me, id, 'Mine Example Limited')).toEqual(['There is no such test.']);
      expect((await makeLive(me, id)).map((todo) => todo.text)).toEqual(['There is no such test.']);
      await retire(me, id);
      expect(await everything(id), name).toEqual(before);
    }
  }
});

test('nor does the database, whatever a page might ask it', async () => {
  const { own } = world.b;
  const run = (sql: string, values: unknown[]) => asPerson(world.a.team[0].signInId, async (db) => (await db.query(sql, values)).rowCount);
  const before = await everything(own.draftId);
  expect(await run(`update app.own_test set title = 'Mine' where id = $1`, [own.draftId])).toBe(0);
  expect(await run(`update app.trap set caught = 'Mine' where id = $1`, [own.draftTrapId])).toBe(0);
  expect(await run('delete from app.trap where id = $1', [own.draftTrapId])).toBe(0);
  await expect(run('insert into app.trap (test_version_id) values ($1)', [own.draftId])).rejects.toThrow(/row-level security/);
  for (const [sql, value] of [
    ['insert into app.own_test (title, company_id) values ($$Theirs$$, $1)', world.b.id],
    ['update app.own_test set company_id = $1', world.b.id],
    ['update app.own_test set copied_from = $1', world.a.versionId],
    ['delete from app.own_test where id = $1', world.a.own.draftId],
    ['update app.test_version set title = $$Mine$$ where id = $1', world.a.own.draftId],
    ['update app.trap set test_version_id = $1', own.draftId],
  ]) await expect(run(sql, [value]), sql).rejects.toThrow(/permission denied/);
  expect(await everything(own.draftId)).toEqual(before);
  // Its own guide is locked once the test can be used.
  expect(await run(`update app.trap set caught = 'New' where test_version_id = $1`, [world.a.own.liveId])).toBe(0);
  // A candidate and a stranger can't start one either.
  for (const who of [world.a.candidates.running, world.admin, world.stranger]) {
    await expect(asPerson(who.signInId, (db) => db.query(`insert into app.own_test (title) values ('Mine')`))).rejects.toThrow();
  }
});

test('a company writes a test and uses it, before it is approved, and nobody else can choose it', async () => {
  const fresh = (await newWorld()).fresh;
  const me = of(fresh);
  const id = await addDraft(me, whole);
  expect((await version(me, id))!).toMatchObject({ title: whole.title, state: 'draft', kind: 'company', companyName: fresh.name });
  expect(await saveWording(me, id, { ...(await version(me, id))!, twist: 'About {other side}' })).toBe(true);
  expect(await saveGuide(me, id, { ...whole, modelAnswer: 'New answer' })).toBe(true);
  expect(await saveTrap(me, id, null, { ...trap, whatItDoes: 'Added' })).toBe(true);
  const added = (await version(me, id))!.traps.find((t) => t.whatItDoes === 'Added')!;
  expect(await saveTrap(me, id, added.id, { ...added, whatItDoes: 'Changed' })).toBe(true);
  expect(await removeTrap(me, id, added.id)).toBe(true);
  const before = (await version(me, id))!;
  expect(await replaceDraft(me, id, before, { ...before, email: 'From {other side}' })).toBe(true);
  expect(await saveNames(me, id, 'One Example Limited\nTwo Example Limited')).toEqual([]);
  expect((await preview(me, id, 2))!.copy.twist).toBe('About Two Example Limited');
  expect(await version(me, id)).toMatchObject({ modelAnswer: 'New answer', email: 'From {other side}', traps: { length: whole.traps.length } });

  const day = '2099-01-01';
  const role = { jobTitle: 'Job', testId: id, closesOn: day, deleteOn: '' };
  expect(await testsToChoose(me)).toEqual([]);
  expect(await addRole(me, role)).toHaveProperty('problem'); // It hasn't approved the test yet.
  expect(await makeLive(me, id)).toEqual([]);
  expect(await testsToChoose(me)).toMatchObject([{ id, kind: 'company' }]);
  expect((await testsToChoose(of(world.a))).map((t) => t.id)).not.toContain(id);
  expect(await addRole(of(world.a), role)).toHaveProperty('problem');
  expect(await saveWording(me, id, wording)).toBe(false); // Everyone who sits it gets the same one.
  expect(await backToDraft(me, id)).toBe(true);
  expect(await makeLive(me, id)).toEqual([]);
  expect(await addRole(me, role)).toHaveProperty('id');
  expect(await backToDraft(me, id)).toBe(false);
  await retire(me, id);
  expect(await testsToChoose(me)).toEqual([]);
  expect((await versions(me)).map((v) => [v.id, v.state])).toEqual([[id, 'retired']]);
});

test('an unfinished test of a company’s own can’t be approved', async () => {
  const me = of(world.a);
  const id = await addVersion(me, 'Unfinished');
  expect(await makeLive(me, id)).not.toEqual([]);
  expect((await version(me, id))!.state).toBe('draft');
});

test('changing a template makes a copy, and leaves the template as it was', async () => {
  const me = of(world.a);
  const template = await asSystem((db) => newVersion(db, 'live'));
  const before = await everything(template);
  const found = (await templateToCopy(me, template))!;
  expect(found).toMatchObject({ modelAnswer: 'hidden-model-answer', twist: 'secret-twist about {other side}', traps: [{ decoy: false }, { decoy: true }] });
  expect(JSON.stringify(found)).not.toMatch(/Name\d+x|hidden-ai-notes/); // Neither the template's names nor the notes on its draft.
  const count = async () => (await versions(me)).length;
  const had = await count();
  expect(await templateToCopy(me, template)).not.toBeNull();
  expect(await count()).toBe(had); // Reading it to change it leaves nothing behind.

  const id = (await addCopy(me, template, { ...found, title: 'Our copy', twist: 'New twist', otherSides: ['Fresh Example Limited'] }))!;
  expect(await count()).toBe(had + 1);
  expect(await version(me, id)).toMatchObject({
    title: 'Our copy', twist: 'New twist', email: found.email, state: 'draft', kind: 'company', otherSides: ['Fresh Example Limited'], candidates: 0,
  });
  expect((await version(me, id))!.traps).toHaveLength(2);
  expect((await everything(id)).test).toMatchObject({ copied_from: template, company_id: world.a.id });
  expect(await saveWording(me, id, wording)).toBe(true);
  expect(await removeTrap(me, id, (await version(me, id))!.traps[0].id)).toBe(true);
  expect(await everything(template)).toEqual(before);
  expect(await version(of(world.b), id)).toBeNull();
});

test('only an approved company can copy, and only a live template', async () => {
  const template = await asSystem((db) => newVersion(db, 'live'));
  const tries: [Person, string][] = [
    [of(world.fresh), template],
    ...[world.draftId, world.spareId, world.demoId, world.b.versionId, world.b.own.liveId, world.a.own.liveId, crypto.randomUUID()]
      .map((id): [Person, string] => [of(world.a), id]),
  ];
  for (const [me, id] of tries) {
    expect(await templateToCopy(me, id)).toBeNull();
    expect(await addCopy(me, id, whole)).toBeNull();
  }
  for (const who of [world.a.candidates.running, world.admin, world.stranger]) {
    const { rows } = await asPerson(who.signInId, (db) => db.query('select app.copy_template($1) as id', [template]));
    expect(rows).toEqual([{ id: null }]);
  }
});

test('a template and its copies never share a name for the other side', async () => {
  const template = await asSystem((db) => newVersion(db, 'live'));
  await saveNames(admin, template, 'Shared Example\nTemplate Example');
  const copy = async (side: Side, ...otherSides: string[]) => (await addCopy(of(side), template, { ...whole, otherSides }))!;
  const namesOf = async (id: string) => (await version(admin, id))!.otherSides;
  const first = await copy(world.a, 'shared  EXAMPLE', 'First Example', 'Spare Example');
  expect(await namesOf(first)).toEqual(['First Example', 'Spare Example']);
  const second = await copy(world.b, 'First Example', 'Second Example');
  expect(await namesOf(second)).toEqual(['Second Example']);
  // By hand too, on a copy and on the template.
  expect(await saveNames(of(world.b), second, 'Second Example\nTEMPLATE example\nThird Example')).toEqual(['“TEMPLATE example” is already on another version of this test']);
  expect(await namesOf(second)).toEqual(['Second Example', 'Third Example']);
  expect(await saveNames(admin, template, 'Shared Example\nThird Example')).toEqual(['“Third Example” is already on another version of this test']);
  // Nor one that a candidate has already had.
  await asSystem((db) => db.query(`update app.test_version set other_sides_used = '{Gone Example}' where id = $1`, [first]));
  expect(await namesOf(await copy(world.b, 'Gone Example', 'Fourth Example'))).toEqual(['Fourth Example']);
  // Asked for at the same moment, only one copy gets it. The second waits for the first to finish.
  let late!: Promise<string[]>;
  await asSystem(async (db) => {
    await db.query(`update app.test_version set other_sides = '{Wanted Example}' where id = $1`, [first]);
    late = saveNames(of(world.b), second, 'Wanted Example');
    await expect.poll(async () => (await db.query('select from pg_locks where not granted')).rowCount).toBeGreaterThan(0);
  });
  expect(await late).toEqual(['“Wanted Example” is already on another version of this test']);
  // Tests that have nothing to do with each other may share one.
  expect(await namesOf(await addDraft(of(world.a), { ...whole, otherSides: ['Shared Example'] }))).toEqual(['Shared Example']);
});

test('the admin can write a test for one company, which then stays with it', async () => {
  const id = await addDraft(admin, whole);
  expect(await savePurpose(admin, id, { kind: 'company', companyId: world.a.id, about: '' })).toBe(true);
  expect((await version(of(world.a), id))!.title).toBe(whole.title);
  expect(await version(of(world.b), id)).toBeNull();
  expect(await version(admin, id)).toMatchObject({ kind: 'company', companyName: expect.stringMatching(/^Company /) });
  for (const purpose of [{ kind: 'template', about: '' }, { kind: 'company', companyId: world.b.id, about: '' }] as const) {
    expect(await savePurpose(admin, id, purpose)).toBe(false);
  }
  expect(await version(of(world.b), id)).toBeNull();
  await expect(savePurpose(of(world.a), id, { kind: 'template', about: '' })).rejects.toThrow('Only the admin can do this');
});

test('each company can ask the AI 30 times a day, even all at once, and the admin as often as he likes', async () => {
  const { a, b } = await newWorld();
  const [mine, colleague] = a.team.map((person) => of({ id: a.id, team: [person] }));
  const asks = await Promise.allSettled(Array.from({ length: 34 }, (_, i) => instructions(i % 2 ? mine : colleague)));
  expect(asks.filter((ask) => ask.status === 'fulfilled').map((ask) => ask.value)).toEqual(Array(30).fill('hidden-skill'));
  await expect(instructions(mine)).rejects.toThrow('Your company has used its 30 AI requests for today.');
  expect(await instructions(of(b))).toBe('hidden-skill');
  for (let i = 0; i < 31; i++) expect(await instructions(admin)).toBe('hidden-skill');
  // Tomorrow it starts again.
  await asSystem((db) => db.query('update app.ai_request set day = day - 1 where company_id = $1', [a.id]));
  expect(await instructions(mine)).toBe('hidden-skill');
});

test('nobody can read the AI’s instructions or change the count, and candidates can’t ask at all', async () => {
  for (const who of [world.a.team[0], world.a.candidates.running, world.admin]) {
    for (const sql of ['select words from app.skill', 'select * from app.ai_request', 'delete from app.ai_request', 'update app.ai_request set used = 0']) {
      await expect(asPerson(who.signInId, (db) => db.query(sql))).rejects.toThrow(/permission denied/);
    }
  }
  for (const who of [world.a.candidates.running, world.admin, world.stranger]) {
    await expect(asPerson(who.signInId, (db) => db.query('select app.ask_ai()'))).rejects.toThrow(/Only a company/);
  }
  await expect(instructions({ ...world.a.candidates.running, kind: 'candidate', name: 'Kit', companyId: null, companyName: null })).rejects.toThrow('Only the admin can do this');
});
