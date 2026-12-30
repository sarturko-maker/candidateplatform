// Asking our AI, from the server: what it is sent, what happens to a bad answer, and
// how instructions are counted. The browser's side is in tests/browser/working-with-ai.test.ts.
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { limits } from '@/lib/ai';
import { askHouse, asksOf, endOwn, saveWork, startOwn } from '@/lib/attempt';
import { writeContract } from '@/lib/contract';
import { asPerson, asSystem } from '@/lib/db';
import { get } from '@/lib/files';
import { companies } from '@/lib/own-ai';
import { currentParagraphs } from '@/lib/redline';
import { sampleContract } from '@/lib/sample-contract';
import type { Person } from '@/lib/sign-in';
import { answer, madeUpKey, nothing, pretendAi, send } from '../pretend-ai';
import { newWorld } from '../world';

const asking = { instruction: 'Make it 30 days, marker-instruction', files: ['Policy', 'Made up'] };
const edit = { target_text: 'within 14 days', new_text: 'within 30 days' };
const good = answer({ edits: [edit] });
let ai: Awaited<ReturnType<typeof pretendAi>>;
let logged: string;
beforeEach(() => {
  logged = '';
  for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) vi.spyOn(console, name).mockImplementation((...words) => { logged += `${words.join(' ')}\n`; });
  limits.wait = 0.01;
});
afterEach(async () => {
  vi.restoreAllMocks();
  await ai?.stop();
  limits.chat = 60;
  expect(logged).not.toMatch(/marker|secret-|made-up-key/);
});
async function sitting() {
  const world = await newWorld();
  await asSystem((db) => db.query('update app.test_version set contract = $2 where id = $1', [world.a.versionId, JSON.stringify(sampleContract)]));
  const who = world.a.candidates.running;
  return { world, id: who.attemptId, me: { ...who, kind: 'candidate' } as unknown as Person };
}
const log = (id: string) => asSystem(async (db) => (await db.query(`select detail from app.work_log where attempt_id = $1 and event = 'instruction' order by id`, [id])).rows.map(({ detail }) => detail));
const save = async (me: Person, id: string, turn: number, ask: number | null, page: string, without: number[] = []) => saveWork(me, id, { page, base: 0, turn },
  { reply: '', contract: await writeContract(sampleContract), revisions: [], comments: [], ask, without, undone: '', last: null });

test('our AI is sent the contract, the email, the chosen files and the instruction, and nothing else', async () => {
  const { me, id } = await sitting();
  ai = await pretendAi(good);
  expect(await askHouse(me, id, asking)).toEqual({ ask: expect.any(Number), edits: [edit], problem: '', used: 1 });
  expect(Object.keys(ai.given()).sort()).toEqual(['contract', 'email', 'files', 'instruction']);
  expect(ai.given()).toMatchObject({ files: [{ name: 'Policy', text: 'secret-file-2' }], instruction: asking.instruction, contract: expect.stringContaining('within 14 days of its date') });
  expect(ai.sent[0].headers.authorization).toBe(`Bearer ${madeUpKey}`);
  expect(ai.told()).not.toMatch(/marker|secret-/);
  expect(ai.sent[0].body).toMatchObject({ max_tokens: 16_000 }); // It thinks before it answers, and that counts.
  const everything = JSON.stringify(ai.sent[0].body);
  expect(everything).not.toMatch(/hidden-|\btrap|decoy|people\.example|\{other side\}/i);
  expect(everything).not.toContain(me.id);
  expect(await log(id)).toMatchObject([{ way: 'house AI', model: 'made-up-model', files: ['Policy'], state: 'answered', edits: [edit] }]);
});

test('the edits go into the contract that the page sends, once or again, and never twice over', async () => {
  const { me, id } = await sitting();
  ai = await pretendAi(good);
  const { ask } = (await askHouse(me, id, asking))!;
  const page = randomUUID();
  for (const turn of [1, 2]) { // As when the first answer was lost on its way back.
    expect(await save(me, id, turn, ask, page)).toMatchObject({ result: 'saved', ask: { id: ask, putIn: true, edits: [{ ...edit, refused: false }] } });
    expect((await currentParagraphs((await get(`attempt/${id}/contract.docx`))!)).join()).toContain('within 30 days of its date');
  }
  expect((await log(id))[0].edits).toMatchObject([{ ...edit, outcome: 'kept' }]);
  // Thrown out: the page sends the contract without it.
  expect(await save(me, id, 3, null, page)).not.toHaveProperty('ask');
  expect((await log(id))[0].edits).toMatchObject([{ outcome: 'thrown out' }]);
  // That stays on the record, whatever the page then says about them.
  expect(await save(me, id, 4, ask, page)).not.toHaveProperty('ask');
  await save(me, id, 5, null, page, [ask!]);
  expect((await log(id))[0].edits).toMatchObject([{ outcome: 'thrown out' }]);
  // Others go in, but the page never hears, so its next save is without them. They were never thrown out.
  const second = (await askHouse(me, id, asking))!.ask!;
  expect(await save(me, id, 6, second, page)).toMatchObject({ ask: { putIn: true } });
  await save(me, id, 7, null, page, [second]);
  expect((await log(id))[1].edits).toEqual([edit]);
  expect((await asksOf(me, id)).asks).toMatchObject([{ putIn: true }, { putIn: false }]);
  expect(await save(me, id, 8, second, page)).toMatchObject({ ask: { putIn: true } });
  // An answer to somebody else does nothing.
  const other = await sitting();
  expect(await save(other.me, other.id, 1, ask, page)).not.toHaveProperty('ask');
});

test.each([
  ['empty', answer(''), /it was empty/], ['cut short', answer('{"edits": [', 'length'), /it was cut short/], ['not JSON', answer('marker words'), /wrong shape/],
  ['a list in the wrong shape', answer({ edits: [{ target_text: 7, new_text: 'x' }] }), /wrong shape/], ['refused', send(401, { error: `marker ${madeUpKey}` }), /error 401/],
  ['too busy twice', send(429, {}), /too busy/], ['a dropped line', send(307, '', { location: 'http://127.0.0.1:1/' }), /no connection/],
])('an answer that is %s is explained, recorded and not counted', async (_, reply, words) => {
  const { me, id } = await sitting();
  ai = await pretendAi(reply);
  const got = await askHouse(me, id, asking);
  expect(got).toMatchObject({ edits: [], used: 0, problem: expect.stringMatching(words) });
  expect(got!.problem).toMatch(/^The AI didn’t answer: .*carry on by hand\.$/);
  expect(await log(id)).toMatchObject([{ state: 'failed', problem: got!.problem }]);
});

test('a slow answer is given up on', async () => {
  const { me, id } = await sitting();
  ai = await pretendAi(nothing);
  limits.chat = 0.2;
  expect(await askHouse(me, id, asking)).toMatchObject({ used: 0, problem: expect.stringMatching(/took too long/) });
});

test('a contract that has been made very long isn’t sent, and uses nothing up', async () => {
  const { me, id } = await sitting();
  ai = await pretendAi(good);
  const long = { ...sampleContract, clauses: [...sampleContract.clauses, { heading: 'Long', text: 'pasted words '.repeat(4000) }] };
  await saveWork(me, id, { page: randomUUID(), base: 0, turn: 1 }, { reply: '', contract: await writeContract(long), revisions: [], comments: [], ask: null, without: [], undone: '', last: null });
  expect(await askHouse(me, id, asking)).toMatchObject({ ask: null, used: 0, problem: expect.stringMatching(/too long for our AI/) });
  expect(ai.sent).toHaveLength(0);
  expect(await log(id)).toEqual([]);
});

test('there are ten instructions, even when they are sent at once, and a candidate’s own key uses none', async () => {
  const { me, id } = await sitting();
  ai = await pretendAi(good);
  const got = await Promise.all(Array.from({ length: 12 }, () => askHouse(me, id, asking)));
  expect(got.filter((one) => one!.ask)).toHaveLength(10);
  expect(ai.sent).toHaveLength(10);
  expect(got.find((one) => !one!.ask)!.problem).toMatch(/used all your instructions/);
  expect(await startOwn(me, id, { ...asking, model: 'made-up' })).toMatchObject({ ask: null, used: 10, problem: expect.stringMatching(/isn’t on our list/) });
  const { id: model } = companies.openrouter.models[0];
  const own = (await startOwn(me, id, { ...asking, model }))!;
  expect(own).toMatchObject({ ask: expect.any(Number), used: 10 });
  for (const _ of [1, 2]) expect(await endOwn(me, id, own.ask!, [edit], '')).toMatchObject({ ask: own.ask, edits: [edit], used: 10 }); // Sent again if its answer was lost.
  expect((await log(id)).at(-1)).toMatchObject({ way: 'own key', model, state: 'answered', edits: [edit] });
  expect(await asksOf(me, id)).toMatchObject({ used: 10, asks: { length: 11 } });
  // One that our AI is still thinking about counts. If its answer never comes, it stops counting.
  const first = got.find((one) => one!.ask)!.ask!;
  await asSystem((db) => db.query(`update app.work_log set detail = detail || '{"state": "waiting", "edits": []}' where id = $1`, [first]));
  // Saying from the browser that it failed doesn't give it back.
  await endOwn(me, id, first, [], 'It failed');
  expect((await asksOf(me, id)).asks.find((ask) => ask.id === first)).toMatchObject({ waiting: true, problem: '' });
  expect(await askHouse(me, id, asking)).toMatchObject({ ask: null });
  await asSystem((db) => db.query(`update app.work_log set at = now() - interval '3 minutes' where id = $1`, [first]));
  expect((await asksOf(me, id)).asks.find((ask) => ask.id === first)).toMatchObject({ waiting: false, problem: 'The AI’s answer never reached this page.' });
  expect(await askHouse(me, id, asking)).toMatchObject({ ask: expect.any(Number), used: 10 });
});

test('everyone who sits a test gets the model and the words that it was first sat with', async () => {
  const { me, id, world } = await sitting();
  ai = await pretendAi(good);
  await askHouse(me, id, asking);
  await asSystem((db) => db.query(`update app.test_version set ai_standing = 'The first words' where id = $1`, [world.a.versionId]));
  process.env.AI_MODEL = 'another-model';
  await askHouse(me, id, asking);
  expect(ai.sent[1].body.model).toBe('made-up-model');
  expect(ai.told(1)).toMatch(/^The first words/);
});

test('nobody can ask outside their own test, or once the main part is over', async () => {
  const { me, id, world } = await sitting();
  ai = await pretendAi(good);
  for (const other of [world.b.candidates.running, world.a.team[0], world.admin]) {
    expect(await askHouse(other as unknown as Person, id, asking)).toBeNull();
    expect(await startOwn(other as unknown as Person, id, { ...asking, model: companies.openai.models[0].id })).toBeNull();
    expect((await asksOf(other as unknown as Person, id)).asks).toEqual([]);
    expect((await asPerson(other.signInId, (db) => db.query('select * from app.my_asks($1)', [id]))).rows).toEqual([]);
  }
  await asSystem((db) => db.query(`update app.attempt set main_ends_at = now() - interval '6 seconds' where id = $1`, [id]));
  expect(await askHouse(me, id, asking)).toBeNull();
  expect(ai.sent).toHaveLength(0);
  expect(await log(id)).toEqual([]);
});
