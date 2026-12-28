import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { Asked } from '@/lib/ai';
import { copied } from '@/lib/copied';
import { changedDraft, newDraft, readAsked } from '@/lib/drafting';
import { preparedDraft, preparedPlan } from '@/lib/prepared-answers';
import { word } from '../made-up-files';
import { answer, pretendAi, send } from '../pretend-ai';

const theirs = 'Brackwater Holdings Limited will never accept a cap on liability that is lower than eighteen months of the fees paid under the contract in question.';
const asked: Asked = { description: 'Coffee machines', documents: [`Playbook of BRACKWATER HOLDINGS LIMITED, ask jo@brackwater.example\n${theirs}`] };
const plan = preparedPlan(asked);
const whole = preparedDraft(plan);

let ai: Awaited<ReturnType<typeof pretendAi>>;
beforeEach(() => { vi.spyOn(console, 'info').mockImplementation(() => {}); vi.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(async () => { vi.restoreAllMocks(); await ai?.stop(); });

test('the prepared draft passes every check by itself', async () => {
  ai = await pretendAi(answer(whole));
  expect(await newDraft('skill', asked, plan)).toEqual(whole);
  expect(ai.sent).toHaveLength(1);
});

test('words taken from a document are found, however they are laid out', () => {
  expect(copied(asked.documents, [`Our rule: “${theirs.slice(28).toUpperCase().replaceAll(' ', '\n')}”`])).toHaveLength(1);
  expect(copied(asked.documents, ['We work with Brackwater Holdings on this.'])).toEqual(['brackwater holdings']);
  expect(copied(asked.documents, ['Write to JO@brackwater.example.'])).toEqual(['jo@brackwater.example']);
  // The same position in other words is what we want.
  expect(copied(asked.documents, ['The cap can’t be lower than eighteen months of the fees.', 'Limited liability'])).toEqual([]);
  expect(copied([], [theirs])).toEqual([]);
});

test('a draft that copies a document is sent back once, with what to put right', async () => {
  const files = whole.files.map((f) => (f.name === 'Playbook' ? { ...f, text: theirs } : f));
  ai = await pretendAi(answer({ ...whole, files }), answer({ files: [{ name: 'Playbook', text: 'Our cap is a year and a half of fees.' }] }));
  const draft = await newDraft('skill', asked, plan);
  expect(ai.given(1).change).toContain('will never accept a cap on liability');
  expect(draft).toEqual({ ...whole, files: whole.files.map((f) => (f.name === 'Playbook' ? { ...f, text: 'Our cap is a year and a half of fees.' } : f)) });
});

test('a draft that still copies a document is thrown away', async () => {
  const bad = { ...whole, notes: theirs };
  for (const second of [answer({ notes: theirs }), answer({}), send(500, theirs)]) {
    ai = await pretendAi(answer(bad), second);
    const e: Error = await newDraft('skill', asked, plan).then(() => { throw new Error('It was kept'); }, (e) => e);
    expect(e.message).toMatch(/threw the draft away/);
    expect(e.message).not.toMatch(/brackwater|eighteen/i);
    await ai.stop();
  }
});

test('names that come from a document never reach the list for the other side', async () => {
  ai = await pretendAi(answer({ ...whole, otherSides: ['Mosswell Example Limited', 'Brackwater Holdings Limited'] }));
  expect((await newDraft('skill', asked, plan)).otherSides).toEqual(['Mosswell Example Limited']);
});

test('a slip is sent back once, and a draft that still has one is kept for a person to finish', async () => {
  const slip = { ...whole, twist: 'About {otherside}', email: 'Watch out for the decoy.' };
  ai = await pretendAi(answer(slip), answer({ email: whole.email }));
  expect(await newDraft('skill', asked, plan)).toEqual({ ...whole, twist: slip.twist });
  expect(ai.given(1).change).toMatch(/curly brackets in the twist/);
  expect(ai.given(1).change).toMatch(/“decoy”/);
  await ai.stop();
  ai = await pretendAi(answer(slip), send(500, ''));
  expect(await newDraft('skill', asked, plan)).toEqual(slip);
});

test('a change keeps every part that the AI left alone', async () => {
  ai = await pretendAi(answer({ files: [{ name: 'Policy', text: 'New policy' }], otherSides: ['New Example Limited'] }));
  expect(await changedDraft('skill', whole, 'Another policy')).toEqual(
    { ...whole, files: whole.files.map((f) => (f.name === 'Policy' ? { ...f, text: 'New policy' } : f)) });
  expect(ai.sent).toHaveLength(1);
});

test('what someone asks for is read from the form, and something has to be there', async () => {
  const form = (parts: Record<string, string | File>) => {
    const made = new FormData();
    for (const [name, value] of Object.entries(parts)) made.append(name, value);
    return made;
  };
  const file = new File([await word(['Pay in thirty days.']) as Uint8Array<ArrayBuffer>], 'Policy.docx');
  expect(await readAsked(form({ description: ' Lorries ', documents: file, pasted: 'Our own playbook' }))).toEqual(
    { description: 'Lorries', documents: [expect.stringContaining('Pay in thirty days.'), 'Our own playbook'] });
  // Browsers send an empty file when none was chosen.
  expect(await readAsked(form({ description: 'Lorries', documents: new File([], '') }))).toEqual({ description: 'Lorries', documents: [] });
  await expect(readAsked(form({ description: ' ' }))).rejects.toThrow(/Say what test you want/);
  await expect(readAsked(form({ description: 'x'.repeat(20_001) }))).rejects.toThrow(/too long/);
  await expect(readAsked(form({ pasted: 'x'.repeat(200_001) }))).rejects.toThrow(/too long/);
});
