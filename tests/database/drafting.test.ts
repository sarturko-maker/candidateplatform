// A draft from the AI, from the words in a document to a test in the database.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { asPerson, asSystem } from '@/lib/db';
import { changedDraft, newDraft, readAsked } from '@/lib/drafting';
import { preparedDraft, preparedPlan } from '@/lib/prepared-answers';
import type { Person } from '@/lib/sign-in';
import { changedParts, missing } from '@/lib/version-rules';
import { addDraft, makeLive, replaceDraft, saveWording, instructions, version } from '@/lib/versions';
import { pdf } from '../made-up-files';
import { answer, pretendAi } from '../pretend-ai';
import { everythingKept, newWorld } from '../world';

type World = Awaited<ReturnType<typeof newWorld>>;
let world: World;
let me: Person;
beforeAll(async () => {
  world = await newWorld();
  me = { ...world.admin, kind: 'admin', name: 'Alex', companyId: null, companyName: null };
});
let ai: Awaited<ReturnType<typeof pretendAi>> | undefined;
let logged = '';
beforeEach(() => {
  logged = '';
  for (const name of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, name).mockImplementation((...words) => { logged += `${words.join(' ')}\n`; });
  }
});
afterEach(async () => { vi.restoreAllMocks(); await ai?.stop(); ai = undefined; });

const plan = preparedPlan({ description: 'Coffee machines', documents: [] });
const whole = preparedDraft(plan);
const files = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder, { recursive: true, encoding: 'utf8' }) : [])
  .map((name) => join(folder, name)).filter((name) => statSync(name).isFile());

test('no word of a document is kept, even when the AI copies it into the draft', async () => {
  const marker = `Zq${crypto.randomUUID().replaceAll('-', '')}`;
  const words = `${marker} will only ever sign a contract that lets it leave on one month of written notice, whatever anyone says.`;
  const form = new FormData();
  form.set('description', 'Coffee machines');
  form.set('documents', new File([pdf([[words]]) as Uint8Array<ArrayBuffer>], `${marker}.pdf`));
  const asked = await readAsked(form);
  expect(asked.documents.join()).toContain(marker); // It was read.

  // The AI copies it once, puts that right when told, and the draft is saved.
  ai = await pretendAi(answer({ ...whole, email: words, notes: words }), answer({ email: whole.email, notes: 'Look at clause 2 first.' }));
  const id = await addDraft(me, await newDraft('skill', asked, plan));
  expect(ai.given(1).change).toContain(marker.toLowerCase());
  expect((await version(me, id))!.email).toBe(whole.email);
  // The AI goes on copying it, so there is nothing to save.
  await ai.stop();
  ai = await pretendAi(answer({ ...whole, email: words }));
  await expect(newDraft('skill', asked, plan)).rejects.toThrow(/threw the draft away/);

  const kept = await everythingKept();
  expect(kept).toContain(id); // It looked in the right place.
  expect(kept.toLowerCase()).not.toContain(marker.toLowerCase());
  for (const file of files('.data/test-files')) {
    expect(`${file} ${readFileSync(file, 'latin1')}`.toLowerCase()).not.toContain(marker.toLowerCase());
  }
  expect(logged.toLowerCase()).not.toContain(marker.toLowerCase());
});

test('a whole draft is saved, ready for a person to check', async () => {
  const id = await addDraft(me, whole);
  const { traps, ...rest } = whole;
  const saved = (await version(me, id))!;
  expect(saved).toMatchObject({ ...rest, state: 'draft', candidates: 0 }); // Never live by itself.
  expect(saved.traps.map(({ id: _, ...trap }) => trap)).toEqual(expect.arrayContaining(traps));
  expect(saved.traps).toHaveLength(traps.length);
  expect(missing(saved)).toEqual([]);
});

test('an unfinished draft is saved too', async () => {
  const id = await addDraft(me, { ...whole, title: '', twist: '', traps: [], otherSides: [] });
  expect(await version(me, id)).toMatchObject({ title: 'Untitled test', twist: '', traps: [] });
  expect((await makeLive(me, id)).length).toBeGreaterThan(0);
});

test('a change replaces what changed and says which parts those were', async () => {
  const id = await addDraft(me, whole);
  const before = (await version(me, id))!;
  ai = await pretendAi(answer({ twist: 'New twist', traps: [whole.traps[0]], notes: 'I took one out.' }));
  const after = await changedDraft('skill', before, 'Fewer');
  expect(await replaceDraft(me, id, before, after)).toBe(true);
  const saved = (await version(me, id))!;
  expect(saved).toMatchObject({ twist: 'New twist', notes: 'I took one out.', email: before.email, otherSides: before.otherSides });
  expect(saved.traps).toHaveLength(1);
  expect(changedParts(before, saved)).toEqual(['the twist', 'the guide']);
  expect(changedParts(before, before)).toEqual([]);
});

test('a change never overwrites what someone else did in the meantime', async () => {
  const id = await addDraft(me, whole);
  const before = (await version(me, id))!;
  await saveWording(me, id, { ...before, email: 'Typed by hand' });
  expect(await replaceDraft(me, id, before, { ...before, email: 'From the AI' })).toBe(false);
  expect((await version(me, id))!.email).toBe('Typed by hand');
  // Nor a test that has gone live.
  const now = (await version(me, id))!;
  expect(await makeLive(me, id)).toEqual([]);
  expect(await replaceDraft(me, id, now, { ...now, email: 'From the AI' })).toBe(false);
  expect((await version(me, id))!.email).toBe('Typed by hand');
});

test('the AI’s instructions are for the admin’s tools only', async () => {
  await asSystem((db) => db.query(`insert into app.skill (id, words) values ('write-a-test', 'hidden-skill')
    on conflict (id) do update set words = excluded.words`));
  expect(await instructions(me)).toBe('hidden-skill');
  for (const person of [world.a.team[0], world.a.candidates.running, world.admin]) {
    await expect(asPerson(person.signInId, (db) => db.query('select words from app.skill'))).rejects.toThrow(/permission denied/);
  }
  const before = (await version(me, world.draftId))!;
  // A company's own tests are in company-tests.test.ts.
  const other: Person = { ...world.a.candidates.done, kind: 'candidate', name: 'Kit', companyId: null, companyName: null };
  for (const call of [() => instructions(other), () => addDraft(other, whole), () => replaceDraft(other, world.draftId, before, whole)]) {
    await expect(call()).rejects.toThrow('Only the admin can do this');
  }
});
