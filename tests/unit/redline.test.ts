import { expect, test } from 'vitest';
import { paragraphs, writeContract } from '../../lib/contract.ts';
import { applyAiEdits, currentParagraphs, hideTyping, measure, minuteOf, originalParagraphs, readContract } from '../../lib/redline.ts';
import { countWords } from '../../lib/words.ts';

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

test('words are counted by joining changes that touch, and clauses keep the numbers they started with', async () => {
  const edits = [
    { target_text: 'one year', new_text: 'three years' },
    { target_text: 'Either party', new_text: 'The Customer' },
  ];
  const { file } = await applyAiEdits(await writeContract(contract), edits, '1042', start);
  expect(await measure(file)).toEqual({ added: 4, deleted: 4, parts: ['1', '2'] });
  expect(await measure(await writeContract(contract))).toEqual({ added: 0, deleted: 0, parts: [] });
});

test('only a Word file of a sensible size is read', async () => {
  const file = await writeContract(contract);
  expect(readContract(file)).toEqual(file);
  for (const bad of [Buffer.from('hello'), Buffer.from('PK'), Buffer.alloc(0), Buffer.concat([file, Buffer.alloc(1024 * 1024)])]) expect(readContract(bad)).toBeNull();
});

test.each([['', 0], ['  \n ', 0], ['one', 1], ['two words', 2], ['14 days’ notice – now', 4], ['sub-clause 4.2, please', 3]])(
  '%j has %i words', (text, count) => { expect(countWords(text)).toBe(count); });

test('the time of a typed change is kept to the minute, and nothing else in the file changes', async () => {
  expect(minuteOf('2026-12-28T20:03:14.259Z')).toBe('2026-12-28T20:03:00.001Z');
  for (const other of ['2026-12-28T20:03:14Z', '2026-12-28T20:03:00.001Z', 'not a time']) expect(minuteOf(other)).toBe(other);
  const { file } = await applyAiEdits(await writeContract(contract), [{ target_text: 'one year', new_text: 'two years', comment: 'Longer' }], '1042', start + 14_259);
  const after = await hideTyping(file);
  expect(await currentParagraphs(after)).toEqual(await currentParagraphs(file));
  expect(await originalParagraphs(after)).toEqual(paragraphs(contract));
  expect(await measure(after)).toEqual(await measure(file));
});

test('a contract nested thousands deep is refused quickly', async () => {
  const { DocumentObject } = await import('@adeu/core');
  const doc = await DocumentObject.load(Buffer.from(await writeContract(contract)));
  let inner = doc.element.getElementsByTagName('w:p')[0];
  for (let i = 0; i < 3000; i++) inner = inner.appendChild(inner.ownerDocument!.createElement('w:p'));
  await expect(hideTyping(new Uint8Array(await doc.save()))).rejects.toThrow('isn’t a contract');
});
