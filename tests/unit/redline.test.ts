import { expect, test } from 'vitest';
import { paragraphs, writeContract } from '../../lib/contract.ts';
import { applyAiEdits, currentParagraphs, originalParagraphs } from '../../lib/redline.ts';

const contract = {
  title: 'Made-up Agreement',
  parties: 'Between A Example Limited and B Example Limited.',
  clauses: [
    { heading: 'Term', text: 'This lasts for one year & then “ends”.' },
    { heading: 'Notice', text: 'Either party may give one month’s notice.' },
  ],
};
const start = Date.UTC(2027, 0, 1);

test('the Word file holds the contract, with one paragraph for each clause', async () => {
  const file = await writeContract(contract);
  expect(await originalParagraphs(file)).toEqual(paragraphs(contract));
  expect(await currentParagraphs(file)).toEqual(paragraphs(contract));
});

test('AI edits change the wording, and the original can still be rebuilt', async () => {
  const { file, applied, refused } = await applyAiEdits(await writeContract(contract), [
    { target_text: 'one year', new_text: 'two years' },
    { target_text: 'give one month’s notice', new_text: 'give three months’ notice', comment: 'Longer' },
  ], '1042', start);
  expect(refused).toEqual([]);
  expect(applied.map((e) => e.stamp)).toEqual(['2027-01-01T00:00:00Z', '2027-01-01T00:00:01Z']);
  expect((await currentParagraphs(file)).slice(2)).toEqual([
    '1. Term. This lasts for two years & then “ends”.',
    '2. Notice. Either party may give three months’ notice.',
  ]);
  expect(await originalParagraphs(file)).toEqual(paragraphs(contract));
});

test('an edit whose words are missing or appear twice is refused, and the rest go in', async () => {
  const { file, applied, refused } = await applyAiEdits(await writeContract(contract), [
    { target_text: 'zebra', new_text: 'horse' },
    { target_text: 'Example Limited', new_text: 'Example plc' },
    { target_text: 'one year', new_text: 'two years' },
  ], '1042', start);
  expect(refused.map((e) => e.target_text)).toEqual(['zebra', 'Example Limited']);
  expect(applied.map((e) => e.target_text)).toEqual(['one year']);
  expect(await originalParagraphs(file)).toEqual(paragraphs(contract));
});
