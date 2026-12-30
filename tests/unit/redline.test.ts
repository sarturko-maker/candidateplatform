import { DocumentObject } from '@adeu/core';
import { expect, test } from 'vitest';
import { paragraphs, writeContract } from '../../lib/contract.ts';
import { applyAiEdits, currentParagraphs, followUp, giveBack, hideTyping, measure, minuteOf, originalParagraphs, placeOf, putIn, readContract } from '../../lib/redline.ts';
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
    { target_text: 'give one month’s notice', new_text: 'give three months’ notice' },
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

test('an edit over words that had been added counts by its own words, and remembers the ones it took out', async () => {
  const put = (file: Uint8Array, asks: Awaited<ReturnType<typeof putIn>>['asks'], target_text: string, new_text: string) =>
    putIn(file, [...asks, { id: asks.length + 1, edits: [{ target_text, new_text }] }], asks.length + 1, '1042');
  const outcomes = (asks: Awaited<ReturnType<typeof followUp>>) => asks.map(({ edits: [{ outcome }] }) => outcome);
  const one = await put(await writeContract(contract), [], 'one year', 'two whole years');
  expect(one.asks[0].edits[0].taken).toEqual([]);
  const two = await put(one.file, one.asks, 'two whole years', 'five whole years');
  expect(outcomes(two.asks)).toEqual(['changed', 'kept']);
  expect(two.asks[1].edits[0]).toMatchObject({ was: '[+]five', taken: [{ words: 'two', date: two.asks[0].edits[0].stamp, before: '1. Term. This lasts for ', after: ' whole years & then “ends”.' }] });
  // Taking out only what was added leaves no mark at all, and is still one suggestion.
  const three = await put(two.file, two.asks, 'five whole years', 'five years');
  expect(outcomes(three.asks)).toEqual(['changed', 'kept', 'kept']);
  expect(three.asks[2].edits[0]).toMatchObject({ was: '', taken: [{ words: expect.stringContaining('whole') }] });
});

test('words around an edit can change without changing the edit', async () => {
  const both = await putIn(await writeContract(contract), [{ id: 1, edits: [{ target_text: 'Either party may give one month’s notice', new_text: 'Each party may give two months’ notice' }] }], 1, '1042');
  const { file, asks } = await putIn(both.file, [...both.asks, { id: 2, edits: [{ target_text: 'party may give', new_text: 'party can give' }] }], 2, '1042');
  expect(asks.map(({ edits: [{ outcome }] }) => outcome)).toEqual(['kept', 'kept']);
  // A word typed inside what the AI added does change it.
  const inside = await putIn(file, [...asks, { id: 3, edits: [{ target_text: 'two months’', new_text: 'two whole months’' }] }], 3, '1042');
  expect(inside.asks.map(({ edits: [{ outcome }] }) => outcome)).toEqual(['changed', 'kept', 'kept']);
});

test('what an edit took out goes back once it is undone, with the date it had', async () => {
  // As the editor saves it: without words that were added and then taken out, and here without the AI's edit.
  const undo = async (file: Uint8Array, stamp: string) => {
    const doc = await DocumentObject.load(Buffer.from(file));
    for (const ins of [...doc.element.getElementsByTagName('w:ins')]) {
      for (const del of [...ins.getElementsByTagName('w:del')]) del.parentNode!.removeChild(del);
      if (ins.getAttribute('w:date') === stamp) ins.parentNode!.removeChild(ins);
    }
    return new Uint8Array(await doc.save());
  };
  const ask = (id: number, target_text: string, new_text: string) => ({ id, edits: [{ target_text, new_text }] });
  const one = await putIn(await writeContract(contract), [ask(1, 'one year', 'two years')], 1, '1042');
  const two = await putIn(one.file, [...one.asks, ask(2, 'two years', 'five years')], 2, '1042');
  const [edit] = two.asks[1].edits;
  const undone = await undo(two.file, edit.stamp!);
  expect((await currentParagraphs(undone))[2]).toBe('1. Term. This lasts for  years & then “ends”.');
  const { file, lost } = await giveBack(undone, edit.taken!, '1042');
  expect(lost).toEqual([]);
  expect((await currentParagraphs(file))[2]).toBe('1. Term. This lasts for two years & then “ends”.');
  expect(await originalParagraphs(file)).toEqual(paragraphs(contract));
  expect((await followUp(file, two.asks)).map(({ edits: [{ outcome }] }) => outcome)).toEqual(['kept', 'thrown out']);
  // Nowhere to go.
  expect(await giveBack(undone, [{ ...edit.taken![0], before: 'zebra zebra', after: 'horse horse' }], '1042')).toMatchObject({ lost: ['two'] });
});

test('the place for words that go back is found by what is around them', () => {
  const taken = { before: 'The Customer will pay within ', after: ' days of the date of an invoice' };
  expect(placeOf(taken, ['Title', 'The Customer will pay within  days of the date of an invoice.'])).toEqual({ paragraph: 1, at: 29 });
  expect(placeOf(taken, ['It will pay within  days of an invoice.'])).toEqual({ paragraph: 0, at: 19 }); // Changed further off.
  expect(placeOf(taken, ['The Customer will pay within  working days.'])).toEqual({ paragraph: 0, at: 29 }); // Changed on one side.
  expect(placeOf(taken, ['The Supplier waits.', ''])).toBeNull();
  expect(placeOf({ before: '', after: '' }, ['Title', '', 'End'])).toEqual({ paragraph: 1, at: 0 }); // The whole paragraph went.
  expect(placeOf({ before: 'a ', after: '' }, ['a ', 'a '])).toBeNull();
  const began = performance.now(); // A contract made to be slow to search.
  expect(placeOf(taken, [' days of'.repeat(1_000_000)])).toBeNull();
  expect(performance.now() - began).toBeLessThan(1000);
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

test('a long line with no words in it is counted quickly', () => {
  const began = performance.now();
  expect(countWords('-'.repeat(40_000))).toBe(0);
  expect(performance.now() - began).toBeLessThan(1500); // It once took fourteen seconds.
});

test('the time of a typed change is kept to the minute, and nothing else in the file changes', async () => {
  expect(minuteOf('2026-12-28T20:03:14.259Z')).toBe('2026-12-28T20:03:00.001Z');
  for (const other of ['2026-12-28T20:03:14Z', '2026-12-28T20:03:00.001Z', 'not a time']) expect(minuteOf(other)).toBe(other);
  const { file } = await applyAiEdits(await writeContract(contract), [{ target_text: 'one year', new_text: 'two years' }], '1042', start + 14_259);
  const after = (await hideTyping(file))!;
  expect(await currentParagraphs(after)).toEqual(await currentParagraphs(file));
  expect(await originalParagraphs(after)).toEqual(paragraphs(contract));
  expect(await measure(after)).toEqual(await measure(file));
});

test('a contract made to be slow to read is refused, or read quickly', async () => {
  const made = async (change: (p: Element, add: (to: Element, name: string) => Element) => void) => {
    const doc = await DocumentObject.load(Buffer.from(await writeContract(contract)));
    const p = doc.element.getElementsByTagName('w:p')[0] as unknown as Element;
    change(p, (to, name) => to.appendChild(p.ownerDocument.createElement(name)));
    return new Uint8Array(await doc.save());
  };
  const nested = (name: string, times: number) => made((p, add) => { for (let i = 0; i < times; i++) p = add(p, name); });
  expect(await hideTyping(await nested('w:r', 3000))).toBeNull();
  expect(await hideTyping(await nested('w:p', 5))).toBeNull();
  expect(await hideTyping(await made((p, add) => { for (let i = 0; i < 200_000; i++) add(p, 'w:r'); }))).toBeNull();
  expect(await hideTyping(new TextEncoder().encode('PK, but not a Word file'))).toBeNull();

  const names = Array.from({ length: 1000 }, (_, i) => `q${i}`);
  expect(await hideTyping(await made((p) => {
    const top = p.ownerDocument.documentElement;
    for (const name of names) top.setAttribute(`xmlns:${name}`, 'made-up');
    top.setAttribute('mc:Ignorable', names.join(' '));
  }))).toBeNull();

  const attributes = await made((p) => { for (let i = 0; i < 20_000; i++) p.setAttribute(`x:a${i}:date`, '1'); });
  const began = performance.now();
  expect(await hideTyping(attributes)).not.toBeNull();
  expect(performance.now() - began).toBeLessThan(1500); // It once took three seconds.
});
