import { beforeAll, expect, test } from 'vitest';
import { testsToChoose } from '@/lib/company';
import { asSystem } from '@/lib/db';
import type { Person } from '@/lib/sign-in';
import {
  addVersion, backToDraft, makeLive, preview, removeTrap, retire, saveGuide, saveNames, savePurpose, saveTrap, saveWording, version, versions,
} from '@/lib/versions';
import { newPerson, newVersion, newWorld } from '../world';

type World = Awaited<ReturnType<typeof newWorld>>;
let world: World;
let me: Person;
beforeAll(async () => {
  world = await newWorld();
  me = { ...world.admin, kind: 'admin', name: 'Alex', companyId: null, companyName: null };
});
const newDraft = () => asSystem((db) => newVersion(db, 'draft'));
const wording = { title: 'New title', actsFor: '', email: '', files: [], contract: null, twist: '' };
const purpose = { kind: 'template', about: 'New line' } as const;
const guide = { modelAnswer: 'New answer', replyGuide: [], twistGuide: [] };
const trap = { decoy: false, type: '', clauses: '', whatItDoes: 'New', caught: '', partlyCaught: '', interviewQuestion: '' };

const newAttempt = (versionId: string) => asSystem(async (db) => {
  const person = await newPerson(db, 'candidate');
  const { rows: [{ id: roleId }] } = await db.query(`insert into app.role (company_id, job_title, test_version_id, closes_on, delete_on)
    values ($1, 'Job', $2, current_date, current_date + 1) returning id`, [world.a.id, versionId]);
  const { rows: [added] } = await db.query(`insert into app.attempt (role_id, person_id, test_version_id, number, other_side)
    values ($1, $2, $3, 1, 'Chosen by hand') returning other_side as name`, [roleId, person.id, versionId]);
  return { roleId: roleId as string, name: added.name as string };
});

// The leak tests look for these words, so a new column has to have one too, or
// be on the first list here because it gives nothing away.
test('every part of a made-up test holds a word that gives it away', async () => {
  const harmless = {
    test_version: ['id', 'title', 'state', 'kind', 'company_id', 'copied_from', 'created_at', 'other_sides', 'other_sides_used'],
    trap: ['id', 'test_version_id', 'decoy'],
  };
  const forCandidates = ['acts_for', 'email', 'files', 'contract', 'twist'];
  for (const [table, key] of [['test_version', 'id'], ['trap', 'test_version_id']] as const) {
    const { rows } = await asSystem((db) => db.query(`select * from app.${table} where ${key} = $1`, [world.draftId]));
    for (const row of rows) {
      for (const [column, value] of Object.entries(row)) {
        if (harmless[table].includes(column)) continue;
        const kind = forCandidates.includes(column) ? 'secret-' : column === 'about' ? 'shown-' : 'hidden-';
        expect(JSON.stringify(value), `${table}.${column}`).toContain(kind);
      }
    }
    expect(rows).toHaveLength(table === 'trap' ? 2 : 1);
  }
});

test('each attempt gets the next name, even when many are added at once', async () => {
  const id = await newDraft();
  const before = (await version(me, id))!.otherSides;
  const taken = await Promise.all(Array.from({ length: 12 }, () => newAttempt(id)));
  expect(taken.map((t) => t.name).sort()).toEqual(before.slice(0, 12).sort());
  expect(await version(me, id)).toMatchObject({ otherSides: before.slice(12), candidates: 12 });
});

test('with no names left, nobody else can be added', async () => {
  const id = await newDraft();
  expect(await saveNames(me, id, 'Only Example Limited')).toEqual([]);
  expect((await newAttempt(id)).name).toBe('Only Example Limited');
  await expect(newAttempt(id)).rejects.toMatchObject({ code: '23514', constraint: 'other_sides_left' });
  expect((await version(me, id))!.candidates).toBe(1);
});

test('a name is used once, even after the candidate who had it is deleted', async () => {
  const id = await newDraft();
  const { roleId, name } = await newAttempt(id);
  await asSystem((db) => db.query('delete from app.role where id = $1', [roleId]));
  expect(await saveNames(me, id, `Fresh Example Limited\n${name.toUpperCase()}`)).toEqual([`“${name.toUpperCase()}” has already been used`]);
  expect(await version(me, id)).toMatchObject({ candidates: 1, otherSides: ['Fresh Example Limited'] });
});

test('every name that can be saved is, and the rest are given back with the reason', async () => {
  const id = await newDraft();
  expect(await saveNames(me, id, ` One Example \n\none  example\n${'x'.repeat(101)}\nBad {name}\nTwo Example\n`)).toEqual([
    '“one  example” is on the list twice', expect.stringMatching(/^“x{60}…” is longer than 100 characters$/), '“Bad {name}” has curly brackets in it',
  ]);
  expect((await version(me, id))!.otherSides).toEqual(['One Example', 'Two Example']);
});

test('only a draft can be changed', async () => {
  const id = await newDraft();
  const { traps: [{ id: trapId }] } = (await version(me, id))!;
  const changes = [
    () => savePurpose(me, id, purpose), () => saveWording(me, id, wording), () => saveGuide(me, id, guide), () => saveTrap(me, id, null, trap),
    () => saveTrap(me, id, trapId, trap), () => removeTrap(me, id, trapId),
  ];
  expect(await makeLive(me, id)).toEqual([]);
  const live = await version(me, id);
  for (const change of changes) expect(await change()).toBe(false);
  expect(await version(me, id)).toEqual(live);
  await retire(me, id);
  for (const change of changes) expect(await change()).toBe(false);
  expect(await version(me, id)).toEqual({ ...live, state: 'retired' });

  expect(await backToDraft(me, id)).toBe(true);
  for (const change of changes) expect(await change()).toBe(true);
  expect(await version(me, id)).toMatchObject({ title: 'New title', about: 'New line', modelAnswer: 'New answer', state: 'draft' });
});

test('a trap can’t be changed through another test', async () => {
  const [mine, other] = [await newDraft(), await newDraft()];
  const { traps } = (await version(me, other))!;
  await saveTrap(me, mine, traps[0].id, trap);
  await removeTrap(me, mine, traps[0].id);
  expect((await version(me, other))!.traps).toEqual(traps);
});

test('an unfinished test can’t go live', async () => {
  const id = await addVersion(me, 'Unfinished');
  expect(await makeLive(me, id)).not.toEqual([]);
  expect((await version(me, id))!.state).toBe('draft');
  // Nor can a whole one with a slip in it that a candidate would see.
  const slip = await newDraft();
  await saveWording(me, slip, { ...(await version(me, slip))!, twist: 'About {otherside}' });
  expect((await makeLive(me, slip)).map((todo) => todo.box)).toEqual(['twist']);
  expect((await version(me, slip))!.state).toBe('draft');
});

test('companies can choose a test only while it is live, and one in use can’t go back to a draft', async () => {
  const them: Person = { ...world.a.team[0], kind: 'company', name: 'Sam', companyId: world.a.id, companyName: 'A' };
  const offered = async (id: string) => (await testsToChoose(them)).some((t) => t.id === id);
  const id = await newDraft();
  expect(await offered(id)).toBe(false);
  await makeLive(me, id);
  expect(await offered(id)).toBe(true);
  await newAttempt(id);
  expect(await backToDraft(me, id)).toBe(false);
  await retire(me, id);
  expect(await offered(id)).toBe(false);
  expect(await backToDraft(me, id)).toBe(false);
  expect((await version(me, id))!.state).toBe('retired');
});

test('companies can’t choose a demo, which can go live with no names', async () => {
  const them: Person = { ...world.a.team[0], kind: 'company', name: 'Sam', companyId: world.a.id, companyName: 'A' };
  const id = await newDraft();
  await saveNames(me, id, '');
  expect((await makeLive(me, id)).map((todo) => todo.box)).toEqual(['names']);
  await savePurpose(me, id, { kind: 'demo', about: '' });
  expect(await makeLive(me, id)).toEqual([]);
  expect((await testsToChoose(them)).some((t) => t.id === id)).toBe(false);
});

test('a preview uses up no names, and each number shows another one', async () => {
  const id = await newDraft();
  await saveNames(me, id, 'One Example\nTwo Example');
  const parties = async (which: number) => (await preview(me, id, which))!.copy.contract!.parties;
  expect(await parties(1)).toBe('Between One Example and secret-client.');
  expect(await parties(2)).toBe('Between Two Example and secret-client.');
  expect(await parties(3)).toBe(await parties(1)); // Round again.
  expect((await version(me, id))!.otherSides).toHaveLength(2);
  await saveNames(me, id, '');
  expect(await parties(1)).toContain('Made-up Example Limited');
});

test('none of the admin’s tools for tests work for anyone else', async () => {
  const id = await newDraft();
  const before = await version(me, id);
  for (const kind of ['company', 'candidate'] as const) {
    const other: Person = { ...world.a.team[0], kind, name: 'Sam', companyId: world.a.id, companyName: 'A' };
    for (const call of [
      () => versions(other), () => version(other, id), () => addVersion(other, 'X'), () => savePurpose(other, id, purpose), () => saveWording(other, id, wording),
      () => saveGuide(other, id, guide), () => saveTrap(other, id, null, trap), () => removeTrap(other, id, before!.traps[0].id),
      () => saveNames(other, id, 'X'), () => makeLive(other, id), () => retire(other, id), () => backToDraft(other, id), () => preview(other, id),
    ]) await expect(call()).rejects.toThrow('Only the admin can do this');
  }
  expect(await version(me, id)).toEqual(before);
});
