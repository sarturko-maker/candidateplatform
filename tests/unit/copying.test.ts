// What the AI is sent, and what we make of its answer, when a company changes a template.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { listChanges } from '@/lib/ai';
import { changedCopy } from '@/lib/drafting';
import { preparedDraft, preparedPlan } from '@/lib/prepared-answers';
import { answer, pretendAi } from '../pretend-ai';

let ai: Awaited<ReturnType<typeof pretendAi>>;
beforeEach(() => { vi.spyOn(console, 'info').mockImplementation(() => {}); });
afterEach(async () => { vi.restoreAllMocks(); await ai.stop(); });
const template = { ...preparedDraft(preparedPlan({ description: 'Coffee machines', documents: [] })), modelAnswer: 'hidden-model-answer', notes: 'hidden-notes' };
const names = ['Willowmere Example Limited', 'Oakhanger Example Limited'];

test('the list of changes is made without the guide, which the company may not have seen', async () => {
  ai = await pretendAi(answer({ changes: ['Clause 1 is about lorries.', ''] }));
  const { title, actsFor, email, files, contract, twist } = template;
  expect(await listChanges('skill', { title, copy: { actsFor, email, files, contract, twist } }, 'Lorries')).toEqual(['Clause 1 is about lorries.']);
  expect(ai.given()).toMatchObject({ change: 'Lorries', test: { title, email, twist } });
  expect(JSON.stringify(ai.given())).not.toMatch(/hidden-|modelAnswer|traps|otherSides/);
});

test('a copy keeps to the agreed list, and has a title and names of its own', async () => {
  ai = await pretendAi(answer({ twist: 'New twist', otherSides: names }));
  const made = await changedCopy('skill', template, 'Lorries', ['The twist changes.']);
  expect(ai.given()).toMatchObject({ change: 'Lorries', agreed: ['The twist changes.'], test: { modelAnswer: 'hidden-model-answer' } });
  expect(JSON.stringify(ai.given())).not.toContain(template.otherSides[0]); // The AI isn't sent the template's names.
  expect(made).toMatchObject({ title: `${template.title}, changed`, twist: 'New twist', email: template.email, otherSides: names });
});

test('a copy without new names is refused', async () => {
  ai = await pretendAi(answer({ twist: 'New twist' }));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await expect(changedCopy('skill', template, 'Lorries', ['The twist changes.'])).rejects.toThrow(/wrong shape/);
});
