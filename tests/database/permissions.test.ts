// Every kind of person, and someone signed out, against every table.
import { beforeAll, expect, test } from 'vitest';
import { standing } from '@/lib/company';
import { allowCandidates, approve, waiting } from '@/lib/customers';
import { asPerson, asSystem } from '@/lib/db';
import { demos, openDemo, openTemplate } from '@/lib/open-tests';
import type { Person } from '@/lib/sign-in';
import { newPerson, newVersion, newWorld, states, type Company, type Someone, type State } from '../world';

type World = Awaited<ReturnType<typeof newWorld>>;
type Db = Parameters<Parameters<typeof asSystem>[0]>[0];
let world: World;
let names: Map<string, string>; // What to call each row, so that a failure can be read.
beforeAll(async () => {
  world = await newWorld();
  names = new Map([[world.admin.id, 'admin'], [world.demoId, 'demo'], [world.fresh.id, 'fresh'], [world.fresh.team[0].id, 'fresh team']]);
  for (const side of ['a', 'b'] as const) {
    const c = world[side];
    c.team.forEach((p, i) => names.set(p.id, `${side} team ${i}`));
    for (const id of [c.id, c.versionId, c.trapId, c.roleId, c.orderId, c.scoreId]) names.set(id, side); // The decoy goes unnamed.
    for (const [name, id] of [['draft', c.own.draftId], ['draft', c.own.draftTrapId], ['live', c.own.liveId], ['copy', c.own.copyId]]) names.set(id, `${side} own ${name}`);
    for (const s of states) {
      names.set(c.candidates[s].id, `${side} ${s}`);
      for (const id of [c.candidates[s].attemptId, c.marks[s]]) names.set(id, `${side} ${s}`);
      names.set(`work ${c.workLog[s]}`, `${side} ${s}`);
    }
  }
});

const personOf = (who: Someone, companyId: string): Person => ({ ...who, kind: 'company', name: 'Sam', companyId, companyName: 'A' });
const refused = 'refused';
const tables = ['ai_request', 'ai_score', 'answer', 'attempt', 'company', 'customer_order', 'log', 'mark', 'own_test', 'person', 'role',
  'sign_in_link', 'sign_up', 'skill', 'test_version', 'trap', 'work_log'] as const;
const views = ['own_test']; // It shows a company its own tests, so the rule is in the view itself.
type Seen = Record<(typeof tables)[number], string[] | typeof refused>;

const nothing: Seen = {
  ai_request: refused, ai_score: refused, customer_order: refused, log: refused, sign_in_link: refused, sign_up: refused, skill: refused,
  answer: [], attempt: [], company: [], mark: [], own_test: [], person: [], role: [], trap: [], work_log: [],
  test_version: ['demo'], // Its title. Anyone may open a demo.
};
const key = (table: string) => (table === 'answer' ? 'attempt_id' : table === 'ai_request' ? 'company_id' : 'id');

// What each table gives, leaving out rows that belong to other tests.
async function seen(read: <T>(work: (db: Db) => Promise<T>) => Promise<T>): Promise<Seen> {
  const result = {} as Seen;
  for (const table of tables) {
    try {
      const { rows } = await read((db) => db.query(`select ${key(table)} as id from app.${table}`));
      result[table] = rows.map(({ id }) => names.get(table === 'work_log' ? `work ${id}` : id) ?? '')
        .filter(Boolean).sort();
    } catch (e) {
      expect((e as Error).message).toMatch(/permission denied/);
      result[table] = refused;
    }
  }
  return result;
}
const seenBy = (person: Someone) => seen((work) => asPerson(person.signInId, work));
const of = (side: string, list: readonly State[]) => list.map((s) => `${side} ${s}`).sort();

test('this file covers every table, and each has its access rules switched on', async () => {
  const { rows } = await asSystem((db) => db.query(
    `select relname as name, relrowsecurity as rules from pg_class
     where relnamespace = 'app'::regnamespace and relkind in ('r', 'p', 'v', 'm', 'f') order by relname`));
  expect(rows).toEqual(tables.map((name) => ({ name, rules: !views.includes(name) })));
});

test.each(['a', 'b'] as const)('company %s sees its own records and nobody else’s', async (side) => {
  const notDeleted = states.filter((s) => s !== 'deleted');
  const everyone: Seen = {
    ...nothing,
    company: [side],
    role: [side],
    person: [...of(side, notDeleted), `${side} team 0`, `${side} team 1`].sort(),
    attempt: of(side, notDeleted),
    // Titles and the line below them. "a" is live, so both may choose it. "b" is retired, so only the company that uses it sees it.
    test_version: [...(side === 'a' ? ['a'] : ['a', 'b']), `${side} own copy`, `${side} own draft`, `${side} own live`, 'demo'].sort(),
    own_test: [`${side} own copy`, `${side} own draft`, `${side} own live`],
    trap: [side, `${side} own draft`], // Of the test that its role uses, and of its own.
    answer: of(side, ['done', 'marked']),
    work_log: of(side, ['marked']),
    mark: of(side, ['marked']),
  };
  // The person who is marking sees their own marks before they finish. A colleague doesn't.
  expect(await seenBy(world[side].team[0])).toEqual({ ...everyone, mark: of(side, notDeleted) });
  expect(await seenBy(world[side].team[1])).toEqual(everyone);
});

test('a company that isn’t approved sees itself, the demos, and no template', async () => {
  expect(await seenBy(world.fresh.team[0])).toEqual({ ...nothing, company: ['fresh'], person: ['fresh team'] });
});

// Gives back what each person gets when they open a test with its exact id.
const opened = (who: Someone, id: string) => asPerson(who.signInId, async (db) =>
  (await db.query('select * from app.open_test($1)', [id])).rows);

test('only an approved company can open a template, while it is live or one of its roles uses it', async () => {
  for (const who of [world.a.team[0], world.b.team[0]]) {
    const [row, ...more] = await opened(who, world.a.versionId);
    expect(more).toEqual([]);
    expect(Object.keys(row).sort()).toEqual(['about', 'acts_for', 'contract', 'email', 'files', 'kind', 'state', 'title', 'twist']);
    expect(JSON.stringify(row)).not.toContain('hidden-');
    for (const id of [world.draftId, world.spareId, world.a.own.liveId, world.b.own.liveId]) expect(await opened(who, id)).toEqual([]);
  }
  expect(await opened(world.a.team[0], world.b.versionId)).toEqual([]); // Retired, and only company b uses it.
  expect(await opened(world.b.team[0], world.b.versionId)).toHaveLength(1);
  for (const who of [world.fresh.team[0], world.a.candidates.running, world.a.candidates.done, world.admin, world.stranger]) {
    expect(await opened(who, world.a.versionId)).toEqual([]);
  }
  expect(await openTemplate(personOf(world.fresh.team[0], world.fresh.id), world.a.versionId)).toBeNull();
  expect(await openDemo(world.a.versionId)).toBeNull(); // Nor by asking for it as a demo.
});

test('anyone can open a demo while it is live, without its guide or the names on its list', async () => {
  const draft = await asSystem((db) => newVersion(db, 'draft', 'demo'));
  for (const who of [world.a.team[0], world.fresh.team[0], world.a.candidates.running, world.stranger]) {
    expect(await opened(who, world.demoId)).toHaveLength(1);
    expect(await opened(who, draft)).toEqual([]);
  }
  const demo = await openDemo(world.demoId);
  expect(demo!.copy.contract!.parties).toBe('Between Made-up Example Limited and open-client.');
  expect(JSON.stringify(demo)).not.toMatch(/hidden-|Name\d+x/);
  const listed = (await demos()).map((d) => d.id);
  expect(listed).toContain(world.demoId);
  for (const id of [draft, world.a.versionId]) expect(listed).not.toContain(id);
});

test('approval opens the templates, and nobody can approve themselves', async () => {
  const { id, team: [person] } = (await newWorld()).fresh;
  const me = personOf(person, id);
  expect(await standing(me)).toEqual({ approved: false, allowed: 5, left: 5 });
  for (const change of ['approved_at = now()', 'candidates_allowed = 99', 'candidates_invited = 0']) {
    await expect(asPerson(person.signInId, (db) => db.query(`update app.company set ${change}`))).rejects.toThrow(/permission denied/);
  }
  const admin: Person = { ...world.admin, kind: 'admin', name: 'Alex', companyId: null, companyName: null };
  expect((await waiting(admin)).find((c) => c.id === id)).toMatchObject({ email: person.email });
  expect(await approve(admin, id)).toEqual([person.email]);
  expect(await approve(admin, id)).toEqual([]); // So nobody is told twice.
  expect((await waiting(admin)).some((c) => c.id === id)).toBe(false);
  expect(await standing(me)).toMatchObject({ approved: true });
  expect((await openTemplate(me, world.a.versionId))!.copy.actsFor).toBe('secret-client');
  for (const kind of ['company', 'candidate'] as const) {
    const other = { ...me, kind };
    for (const call of [() => waiting(other), () => approve(other, id), () => allowCandidates(other, id, 99)]) {
      await expect(call()).rejects.toThrow('Only the admin can do this');
    }
  }
});

test('the trial counts everyone ever invited, even after the role is deleted', async () => {
  const { a, admin: { ...admin } } = await newWorld();
  const me = personOf(a.team[0], a.id);
  expect(await standing(me)).toEqual({ approved: true, allowed: 100, left: 100 - states.length });
  await asSystem((db) => db.query('delete from app.role where id = $1', [a.roleId]));
  expect((await standing(me)).left).toBe(100 - states.length);
  await allowCandidates({ ...admin, kind: 'admin', name: 'Alex', companyId: null, companyName: null }, a.id, 3);
  expect(await standing(me)).toMatchObject({ allowed: 3, left: 0 }); // Never below nothing.
});

test.each(states)('a candidate at "%s" sees only their own name and status', async (state) => {
  expect(await seenBy(world.a.candidates[state])).toEqual({
    ...nothing, person: [`a ${state}`], attempt: state === 'deleted' ? [] : [`a ${state}`],
  });
});

test('the admin has no special access here, because the admin’s tools go another way', async () => {
  expect(await seenBy(world.admin)).toEqual({ ...nothing, person: ['admin'] });
});

test('someone with no account, or signed out, sees nothing', async () => {
  expect(await seenBy(world.stranger)).toEqual(nothing);
  expect(await seen((work) => asSystem(async (db) => {
    await db.query('set local role authenticated');
    return work(db);
  }))).toEqual(nothing);
  expect(() => asPerson('', async () => null)).toThrow('Not signed in');
});

test('knowing the exact id of another company’s record doesn’t help', async () => {
  for (const [me, them] of [[world.a, world.b], [world.b, world.a]]) {
    const ids: Partial<Record<keyof Seen, string>> = {
      company: them.id, role: them.roleId, trap: them.trapId, person: them.team[0].id,
      attempt: them.candidates.marked.attemptId, answer: them.candidates.marked.attemptId,
      mark: them.marks.marked, work_log: them.workLog.marked,
    };
    for (const [table, id] of Object.entries(ids)) {
      const { rows } = await asPerson(me.team[0].signInId, (db) =>
        db.query(`select 1 from app.${table} where ${key(table)} = $1`, [id]));
      expect(rows, table).toEqual([]);
    }
  }
});

test('of someone invited by two companies, each sees only its own side', async () => {
  const both = await asSystem(async (db) => {
    const person = await newPerson(db, 'candidate');
    const ids: string[] = [];
    for (const c of [world.a, world.b]) {
      const { rows: [{ id }] } = await db.query(`insert into app.attempt (role_id, person_id, test_version_id, number, state)
        values ($1, $2, $3, 2001, 'marked') returning id`, [c.roleId, person.id, c.versionId]);
      await db.query('insert into app.answer (attempt_id) values ($1)', [id]);
      ids.push(id);
    }
    return { ...person, ids };
  });
  const attempts = (who: Someone, table: string, column: string) => asPerson(who.signInId, async (db) =>
    (await db.query(`select ${column} as id from app.${table} where ${column} = any ($1)`, [both.ids])).rows.map((r) => r.id));
  for (const [i, c] of [world.a, world.b].entries()) {
    expect(await attempts(c.team[0], 'attempt', 'id')).toEqual([both.ids[i]]);
    expect(await attempts(c.team[0], 'answer', 'attempt_id')).toEqual([both.ids[i]]);
  }
  expect((await attempts(both, 'attempt', 'id')).sort()).toEqual([...both.ids].sort());
  await asSystem((db) => db.query('delete from app.person where id = $1', [both.id]));
});

test.each(['sign_in_id', 'created_at'])('nobody signed in can read a person’s %s', async (column) => {
  await expect(asPerson(world.a.team[0].signInId, (db) => db.query(`select ${column} from app.person`)))
    .rejects.toThrow(/permission denied/);
});

test('a template’s guide opens only to a company with a role that uses it', async () => {
  const { me, use } = await asSystem(async (db) => {
    const { rows: [company] } = await db.query(`insert into app.company (name, approved_at) values ('Looking', now()) returning id`);
    const person = await newPerson(db, 'company', company.id);
    return { me: personOf(person, company.id), use: () => addRole(person, company, world.a.versionId) };
  });
  const guide = async (who: Someone, id = world.a.versionId) => asPerson(who.signInId, async (db) => ({
    answers: (await db.query('select * from app.open_guide($1)', [id])).rowCount,
    traps: (await db.query('select from app.trap where test_version_id = $1', [id])).rowCount,
  }));
  const closed = { answers: 0, traps: 0 };
  expect((await openTemplate(me, world.a.versionId))!.guide).toBeNull();
  expect(await guide(me)).toEqual(closed);
  await use();
  expect(await guide(me)).toEqual({ answers: 1, traps: 2 }); // A trap and a decoy.
  const { guide: open } = (await openTemplate(me, world.a.versionId))!;
  expect(open).toMatchObject({ modelAnswer: 'hidden-model-answer', traps: [{ decoy: false }, { decoy: true }] });
  expect(JSON.stringify(open)).not.toMatch(/hidden-ai-notes|Name\d+x/);
  for (const who of [world.b.team[0], world.fresh.team[0], world.a.candidates.running, world.a.candidates.done, world.a.candidates.marked, world.admin, world.stranger]) {
    expect(await guide(who)).toEqual(closed);
  }
  for (const id of [world.demoId, world.b.versionId, world.b.own.liveId]) expect(await guide(me, id)).toEqual(closed);
});

test.each(['acts_for', 'email', 'files', 'contract', 'twist', 'model_answer', 'reply_guide', 'twist_guide',
  'ai_notes', 'other_sides', 'other_sides_used', '*'])(
  'nobody signed in can read a test’s %s', async (column) => {
    for (const person of [world.a.team[0], world.a.candidates.running, world.admin]) {
      await expect(asPerson(person.signInId, (db) => db.query(`select ${column} from app.test_version`)))
        .rejects.toThrow(/permission denied/);
    }
  });

test('nobody but the company it belongs to can read a test through its own view', async () => {
  for (const who of [world.b.team[0], world.fresh.team[0], world.a.candidates.running, world.a.candidates.done, world.admin, world.stranger]) {
    const { rows } = await asPerson(who.signInId, (db) => db.query('select * from app.own_test where company_id = $1 or id = any ($2)',
      [world.a.id, [world.a.versionId, world.demoId, world.draftId, ...Object.values(world.a.own)]]));
    expect(rows).toEqual([]);
  }
});

test('nobody signed in can reach what the laptop keeps for itself', async () => {
  for (const table of ['local.session', 'local.outbox']) {
    await expect(asPerson(world.a.team[0].signInId, (db) => db.query(`select * from ${table}`)))
      .rejects.toThrow(/permission denied/);
  }
});

test('these are the only changes that anyone signed in may make', async () => {
  const { rows } = await asSystem((db) => db.query(
    `select lower(privilege_type) || ' ' || table_name as change, string_agg(column_name, ', ' order by column_name) as columns
     from information_schema.column_privileges
     where table_schema in ('app', 'local') and grantee in ('authenticated', 'PUBLIC') and privilege_type <> 'SELECT'
     group by 1
     union all
     select lower(privilege_type) || ' ' || table_name, 'whole row' from information_schema.table_privileges
     where table_schema in ('app', 'local') and grantee in ('authenticated', 'PUBLIC') and privilege_type <> 'SELECT'
     order by 1`));
  const trap = 'caught, clauses, decoy, interview_question, partly_caught, ';
  expect(rows).toEqual([
    { change: 'delete person', columns: 'whole row' },
    { change: 'delete trap', columns: 'whole row' },
    { change: 'insert own_test', columns: 'other_sides, title' },
    { change: 'insert person', columns: 'company_id, email, kind, name' },
    { change: 'insert role', columns: 'closes_on, company_id, delete_on, job_title, test_version_id' },
    { change: 'insert trap', columns: `${trap}test_version_id, type, what_it_does` },
    { change: 'update own_test', columns: 'acts_for, ai_notes, contract, email, files, model_answer, other_sides, reply_guide, state, title, twist, twist_guide' },
    { change: 'update trap', columns: `${trap}type, what_it_does` },
  ]);
});

const addPerson = (me: Someone, kind: string, companyId: string | null) => asPerson(me.signInId, (db) =>
  db.query(`insert into app.person (kind, company_id, name, email) values ($1, $2, 'New Example', $3)`,
    [kind, companyId, `${crypto.randomUUID()}@people.example`]));

test('a company can add people to its own team and nowhere else', async () => {
  const [me] = world.a.team;
  const mine = await asSystem((db) => db.query(`insert into app.company (name, approved_at) values ('Mine', now()) returning id`));
  const owner = await asSystem((db) => newPerson(db, 'company', mine.rows[0].id));
  await addPerson(owner, 'company', mine.rows[0].id);
  await expect(addPerson(world.fresh.team[0], 'company', world.fresh.id)).rejects.toThrow(/row-level security/); // Not approved yet.
  for (const [kind, companyId] of [['company', world.b.id], ['admin', null], ['candidate', null]] as const) {
    await expect(addPerson(me, kind, companyId), kind).rejects.toThrow(/row-level security/);
  }
  for (const other of [world.a.candidates.done, world.admin, world.stranger]) {
    await expect(addPerson(other, 'company', world.a.id)).rejects.toThrow(/row-level security/);
    await expect(addPerson(other, 'admin', null)).rejects.toThrow(/row-level security/);
  }
});

test('a company can remove a colleague, but not itself, a candidate or anyone else', async () => {
  const { me, colleague } = await asSystem(async (db) => {
    const { rows: [company] } = await db.query(`insert into app.company (name) values ('Small team') returning id`);
    return { me: await newPerson(db, 'company', company.id), colleague: await newPerson(db, 'company', company.id) };
  });
  const remove = async (by: Someone, id: string) =>
    (await asPerson(by.signInId, (db) => db.query('delete from app.person where id = $1', [id]))).rowCount;
  expect(await remove(me, me.id)).toBe(0);
  expect(await remove(me, colleague.id)).toBe(1);
  const [a] = world.a.team;
  for (const id of [world.b.team[0].id, world.a.candidates.done.id, world.b.candidates.done.id, world.admin.id]) {
    expect(await remove(a, id)).toBe(0);
  }
  for (const other of [world.a.candidates.done, world.admin, world.stranger]) {
    expect(await remove(other, a.id)).toBe(0);
    if (other.id) expect(await remove(other, other.id)).toBe(0);
  }
});

const addRole = (me: Someone, company: Pick<Company, 'id'>, versionId: string) => asPerson(me.signInId, (db) =>
  db.query(`insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
    values ($1, 'New job', $2, current_date, current_date + 1)`, [company.id, versionId]));

test('an approved company can add a role of its own, with a live template or a test of its own', async () => {
  const [live, draft, demo] = await asSystem(async (db) =>
    [await newVersion(db, 'live'), await newVersion(db, 'draft'), await newVersion(db, 'live', 'demo')]);
  const other = (await newWorld()).a;
  await addRole(other.team[0], other, live);
  await addRole(other.team[0], other, other.own.liveId);
  for (const [me, company, version] of [
    [world.a.team[0], world.a, world.b.own.liveId], [world.a.team[0], world.a, world.a.own.draftId], [world.a.team[0], world.a, world.a.own.copyId],
    [world.fresh.team[0], world.fresh, world.a.own.liveId], [world.a.candidates.done, world.a, world.a.own.liveId],
    [world.a.team[0], world.b, live], [world.a.team[0], world.a, draft], [world.b.team[0], world.b, world.b.versionId],
    [world.a.team[0], world.a, demo], [world.fresh.team[0], world.fresh, live],
    [world.a.candidates.done, world.a, live], [world.admin, world.a, live], [world.stranger, world.a, live],
  ] as const) await expect(addRole(me, company, version)).rejects.toThrow(/row-level security/);
});

test('results are never kept for more than 12 months after a role closes', async () => {
  const add = (days: string) => asSystem((db) => db.query(
    `insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
     values ($1, 'Long job', $2, '2027-03-31', $3)`, [world.a.id, world.a.versionId, days]));
  await expect(add('2028-04-01')).rejects.toThrow(/check constraint/);
  await expect(add('2027-03-31')).rejects.toThrow(/check constraint/);
  await add('2028-03-31');
});

test('a company can’t read when or how someone is working, and nobody can change an attempt except through the site’s own functions', async () => {
  const refuse = (who: Someone, sql: string) => expect(asPerson(who.signInId, (db) => db.query(sql)), sql).rejects.toThrow(/permission denied/);
  for (const who of [world.a.team[0], world.a.candidates.running, world.admin]) {
    for (const column of ['number', 'other_side', 'started_at', 'main_ends_at', 'twist_ends_at', 'finished_at', 'rules_accepted_at', 'saves', 'last_page', 'last_turn']) {
      await refuse(who, `select ${column} from app.attempt`);
    }
    for (const column of ['revisions', 'saved_at']) await refuse(who, `select ${column} from app.answer`);
    for (const change of [`update app.attempt set state = 'done'`, `update app.answer set reply = 'x'`, 'delete from app.attempt', `insert into app.work_log (event) values ('x')`]) await refuse(who, change);
    // The steps inside the others, which take whatever attempt they are given.
    for (const step of ['settle(null)', 'hand_in(null)', 'finish(null)', 'take_save(null, null, 0, 0)', 'my_attempt(null)', 'asks_used(null)', 'has_closed(null)', `time_for('main', 0)`]) {
      await refuse(who, `select app.${step}`);
    }
  }
});

const mayRun = ['accept_rules', 'answer_request', 'ask_ai', 'begin_test', 'choose_route', 'copy_template', 'end_ask', 'is_approved', 'may_use', 'my_asks', 'my_company',
  'my_id', 'my_tests', 'open_attempt', 'open_guide', 'open_test', 'save_twist', 'save_work', 'start_ask'];
test('every function that a signed-in person may run is listed here', async () => {
  const { rows } = await asSystem((db) => db.query(`select proname as name from pg_proc
    where pronamespace = 'app'::regnamespace and prorettype <> 'trigger'::regtype and has_function_privilege('authenticated', oid, 'execute') order by proname`));
  expect(rows.map(({ name }) => name)).toEqual(mayRun);
});
